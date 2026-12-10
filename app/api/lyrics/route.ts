import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import {
  cleanArtistName,
  cleanTrackTitle,
  extractAllArtists,
  normalizePlainLyrics,
} from "@/lib/lyrics";
import { decodeHtmlEntities } from "@/lib/search";

const LRCLIB_BASE = "https://lrclib.net/api";
const UPSTREAM_API = process.env.UPSTREAM_API || "https://saaz-next.vercel.app/api";

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

interface LyricsPayload {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
  source: "lrclib" | "saavn" | "none";
}

// Bounded server-side cache to reduce repeated external API calls
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_SIZE = 500;
const serverLyricsCache = new Map<string, { data: LyricsPayload; expiresAt: number }>();

function getCached(key: string): LyricsPayload | null {
  const entry = serverLyricsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    serverLyricsCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: LyricsPayload) {
  if (serverLyricsCache.size >= MAX_CACHE_SIZE) {
    const firstKey = serverLyricsCache.keys().next().value;
    if (firstKey) serverLyricsCache.delete(firstKey);
  }
  serverLyricsCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "ChillMusic/1.0.0 (https://chill-music.app)",
        Accept: "application/json",
      },
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

function normalizeForMatch(value?: string | null): string {
  return decodeHtmlEntities(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isTrackMatch(candTrackRaw: string | undefined, targetTrack: string): boolean {
  const candTrack = normalizeForMatch(candTrackRaw);
  const wantTrack = normalizeForMatch(targetTrack);
  if (!candTrack || !wantTrack) return false;
  return (
    candTrack === wantTrack ||
    candTrack.includes(wantTrack) ||
    wantTrack.includes(candTrack)
  );
}

function isArtistMatch(candArtistRaw: string | undefined, targetArtists: string[]): boolean {
  if (targetArtists.length === 0) return true; // No artist metadata available
  const candArtist = normalizeForMatch(candArtistRaw);
  if (!candArtist) return false;

  return targetArtists.some((artist) => {
    const want = normalizeForMatch(artist);
    if (!want) return false;
    if (candArtist.includes(want) || want.includes(candArtist)) return true;
    const tokens = want.split(" ").filter((t) => t.length > 2);
    return tokens.length > 0 && tokens.every((t) => candArtist.includes(t));
  });
}

function scoreCandidate(
  candidate: LrcLibRecord,
  targetTrack: string,
  targetArtists: string[],
  targetDuration?: number
): number {
  if (!candidate.syncedLyrics && !candidate.plainLyrics && !candidate.instrumental) {
    return -1;
  }
  if (!isTrackMatch(candidate.trackName, targetTrack)) {
    return -1;
  }

  const artistOk = isArtistMatch(candidate.artistName, targetArtists);
  // If we have artist metadata and it doesn't match, reject unless duration is an exact match (±2s) and title is an exact match
  if (targetArtists.length > 0 && !artistOk) {
    const exactTitle =
      normalizeForMatch(candidate.trackName) === normalizeForMatch(targetTrack);
    const exactDuration =
      targetDuration &&
      typeof candidate.duration === "number" &&
      Math.abs(candidate.duration - targetDuration) <= 2;
    if (!(exactTitle && exactDuration)) {
      return -1;
    }
  }

  let score = 0;
  if (candidate.syncedLyrics) score += 100;
  else if (candidate.plainLyrics) score += 50;

  if (normalizeForMatch(candidate.trackName) === normalizeForMatch(targetTrack)) {
    score += 30;
  }
  if (artistOk && targetArtists.length > 0) {
    score += 30;
  }

  if (
    targetDuration &&
    targetDuration > 0 &&
    typeof candidate.duration === "number" &&
    candidate.duration > 0
  ) {
    const diff = Math.abs(candidate.duration - targetDuration);
    if (diff <= 3) score += 25;
    else if (diff <= 10) score += 15;
    else if (diff <= 30) score += 5;
    else if (diff > 60) score -= 20;
  }

  return score;
}

function pickBestCandidate(
  candidates: LrcLibRecord[],
  targetTrack: string,
  targetArtists: string[],
  targetDuration?: number
): LrcLibRecord | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  let best: LrcLibRecord | null = null;
  let bestScore = -1;

  for (const cand of candidates) {
    const s = scoreCandidate(cand, targetTrack, targetArtists, targetDuration);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }

  return best;
}

function toPayload(record: LrcLibRecord): LyricsPayload {
  return {
    syncedLyrics: record.syncedLyrics || null,
    plainLyrics: normalizePlainLyrics(record.plainLyrics) || null,
    instrumental: Boolean(record.instrumental),
    source: "lrclib",
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  const rawTrack = decodeHtmlEntities((searchParams.get("track") || "").trim());
  const rawArtist = decodeHtmlEntities((searchParams.get("artist") || "").trim());
  const rawAlbum = decodeHtmlEntities((searchParams.get("album") || "").trim());
  const durationParam = Number(searchParams.get("duration"));
  const duration =
    Number.isFinite(durationParam) && durationParam > 0
      ? Math.round(durationParam)
      : undefined;

  const cacheKey = `${id}|${rawTrack.toLowerCase()}|${rawArtist.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return NextResponse.json({ success: true, data: cached });
  }

  const cleanedTrack = cleanTrackTitle(rawTrack);
  const primaryArtist = cleanArtistName(rawArtist);
  const allArtists = extractAllArtists(rawArtist);

  try {
    // 1. Exact LRCLIB lookup with track, artist, album, duration
    if (rawTrack && primaryArtist) {
      const exactUrl = new URL(`${LRCLIB_BASE}/get`);
      exactUrl.searchParams.set("track_name", rawTrack);
      exactUrl.searchParams.set("artist_name", primaryArtist);
      if (rawAlbum) exactUrl.searchParams.set("album_name", rawAlbum);
      if (duration) exactUrl.searchParams.set("duration", String(duration));

      const exact: LrcLibRecord | null = await fetchJsonWithTimeout(exactUrl.toString());
      if (exact && (exact.syncedLyrics || exact.plainLyrics || exact.instrumental)) {
        const payload = toPayload(exact);
        setCached(cacheKey, payload);
        return NextResponse.json({ success: true, data: payload });
      }
    }

    // 2. Retry LRCLIB /api/get with cleaned title & primary artist (without album/duration constraints)
    if (cleanedTrack && primaryArtist) {
      const normUrl = new URL(`${LRCLIB_BASE}/get`);
      normUrl.searchParams.set("track_name", cleanedTrack);
      normUrl.searchParams.set("artist_name", primaryArtist);

      const normExact: LrcLibRecord | null = await fetchJsonWithTimeout(normUrl.toString());
      if (
        normExact &&
        (normExact.syncedLyrics || normExact.plainLyrics || normExact.instrumental)
      ) {
        const payload = toPayload(normExact);
        setCached(cacheKey, payload);
        return NextResponse.json({ success: true, data: payload });
      }
    }

    // 3. LRCLIB search with cleaned track + each artist (handles multi-artist / composer-first metadata)
    if (cleanedTrack) {
      for (const artistCandidate of allArtists.slice(0, 2)) {
        const searchUrl = new URL(`${LRCLIB_BASE}/search`);
        searchUrl.searchParams.set("track_name", cleanedTrack);
        searchUrl.searchParams.set("artist_name", artistCandidate);

        const results = await fetchJsonWithTimeout(searchUrl.toString());
        const best = pickBestCandidate(results, cleanedTrack, allArtists, duration);
        if (best) {
          const payload = toPayload(best);
          setCached(cacheKey, payload);
          return NextResponse.json({ success: true, data: payload });
        }
      }

      // 4. Broader LRCLIB search by track_name only (or q), strictly validated against song metadata
      const broadUrl = new URL(`${LRCLIB_BASE}/search`);
      broadUrl.searchParams.set("track_name", cleanedTrack);
      const broadResults = await fetchJsonWithTimeout(broadUrl.toString());
      const broadBest = pickBestCandidate(broadResults, cleanedTrack, allArtists, duration);
      if (broadBest) {
        const payload = toPayload(broadBest);
        setCached(cacheKey, payload);
        return NextResponse.json({ success: true, data: payload });
      }
    }

    // 5. Fallback to upstream JioSaavn lyrics endpoint by song ID
    if (id) {
      const upstream = await fetchJsonWithTimeout(
        `${UPSTREAM_API}/lyrics/${encodeURIComponent(id)}`,
        6000
      );
      const rawLyrics = upstream?.data?.lyrics || upstream?.lyrics;
      const normalized = normalizePlainLyrics(rawLyrics);
      if (normalized) {
        const payload: LyricsPayload = {
          syncedLyrics: null,
          plainLyrics: normalized,
          instrumental: false,
          source: "saavn",
        };
        setCached(cacheKey, payload);
        return NextResponse.json({ success: true, data: payload });
      }
    }

    const emptyPayload: LyricsPayload = {
      syncedLyrics: null,
      plainLyrics: null,
      instrumental: false,
      source: "none",
    };
    return NextResponse.json({ success: true, data: emptyPayload });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch lyrics",
      },
      { status: 500 }
    );
  }
}

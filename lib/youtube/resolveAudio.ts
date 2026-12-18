import { fetchUpstream } from "@/lib/backend-jiosaavn";
import { Song, getAudioUrl } from "@/lib/api";

const VIDEO_PACKAGING_PARENS_RE =
  /\((?:official|official\s+(?:music\s+|lyric\s+|audio\s+)?(?:video|audio|visualizer)|lyric(?:al)?\s*(?:video)?|lyrics?|music\s+video|full\s+(?:song|video|audio)|video\s+song|audio\s+(?:only|song)|audio|video|hd|4k|8k|hq|mv|visualizer|explicit)\)/gi;

const VIDEO_PACKAGING_WORDS_RE =
  /\b(?:official\s+(?:music\s+|lyric\s+|audio\s+)?(?:video|audio|visualizer)|lyric(?:al)?\s+video|full\s+(?:song|video|audio)|video\s+song|audio\s+(?:only|song)|4k|8k|hd|hq|mv)\b/gi;

const VERSION_TAG_PATTERNS: Array<{ tag: string; re: RegExp }> = [
  { tag: "remix", re: /\b(?:remix|freemix|re-?mix)\b/i },
  { tag: "dance_mix", re: /\b(?:dance\s*mix|club\s*mix|dj\s*mix)\b/i },
  { tag: "slowed", re: /\b(?:slowed|slow\s*down|reverb|slowed\s*\+\s*reverb)\b/i },
  { tag: "lofi", re: /\b(?:lofi|lo-fi)\b/i },
  { tag: "live", re: /\b(?:live(?:\s+at|\s+from|\s+in|\s+performance)?)\b/i },
  { tag: "unplugged", re: /\b(?:unplugged)\b/i },
  { tag: "acoustic", re: /\b(?:acoustic)\b/i },
  { tag: "cover", re: /\b(?:cover|originally\s+performed|tribute)\b/i },
  { tag: "karaoke", re: /\b(?:karaoke)\b/i },
  { tag: "instrumental", re: /\b(?:instrumental)\b/i },
  { tag: "mashup", re: /\b(?:mashup)\b/i },
  { tag: "8d", re: /\b(?:8d(?:\s+audio)?)\b/i },
  { tag: "sped_up", re: /\b(?:sped\s*up|nightcore)\b/i },
  { tag: "coke_studio", re: /\b(?:coke\s*studio)\b/i },
];

export interface StreamVerification {
  verified: boolean;
  contentType: string;
  codec: string;
  container: string;
  hasVideoTrack: boolean;
}

export type ResolveAudioErrorCode =
  | "EXACT_AUDIO_UNAVAILABLE"
  | "AUDIO_PROVIDER_TIMEOUT"
  | "PROVIDER_NETWORK_ERROR";

export interface ResolveAudioResult {
  matched: boolean;
  source?: "authorized-audio-catalog";
  song?: Song;
  verification?: StreamVerification;
  errorCode?: ResolveAudioErrorCode;
  reason?: string;
}

function cleanPackaging(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, " ")
    .replace(VIDEO_PACKAGING_PARENS_RE, " ")
    .replace(VIDEO_PACKAGING_WORDS_RE, " ")
    .replace(/^[\s\-–—|:]+|[\s\-–—|:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeExactTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/\((?:from|feat\.?|ft\.?|with)[^)]*\)/gi, " ")
    .replace(/\b(?:feat\.?|ft\.?)\s+.*$/gi, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanChannelName(rawChannel: string): string {
  return rawChannel
    .replace(/\s*-\s*topic$/i, "")
    .replace(/\b(?:vevo|official|music|records|india)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractVersionTags(text: string): Set<string> {
  const tags = new Set<string>();
  for (const { tag, re } of VERSION_TAG_PATTERNS) {
    if (re.test(text)) {
      tags.add(tag);
    }
  }
  return tags;
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

function extractPipeSegments(rawTitle: string): string[] {
  return rawTitle
    .split("|")
    .map((s) => cleanPackaging(s))
    .filter((s) => s.length >= 2);
}

function extractCandidateArtists(candidate: Song): string[] {
  const list: string[] = [];
  if (candidate.primaryArtists) {
    for (const part of candidate.primaryArtists.split(/,|&|\band\b|\bfeat\.?\b|\bft\.?\b/i)) {
      const n = normalizeText(part);
      if (n.length >= 2) list.push(n);
    }
  }
  if (Array.isArray(candidate.artists)) {
    for (const a of candidate.artists) {
      const n = normalizeText(a?.name || "");
      if (n.length >= 2 && !list.includes(n)) list.push(n);
    }
  }
  return list;
}

function isExactRecordingMatch(
  candidate: Song,
  rawYtTitle: string,
  ytChannel: string,
  ytDurationSec: number
): boolean {
  const candName = candidate.name || "";
  const candNorm = normalizeExactTitle(candName);
  if (!candNorm) return false;

  // 1. Exact version / remix / cover / live / slowed status check
  const ytTags = extractVersionTags(rawYtTitle);
  const candTags = extractVersionTags(`${candName} ${candidate.album?.name || ""}`);
  if (!setsEqual(ytTags, candTags)) {
    return false;
  }

  // 2. Exact title identity check (no fuzzy token overlap substitution)
  const ytCleaned = cleanPackaging(rawYtTitle.replace(/\|/g, " "));
  const pipeSegs = extractPipeSegments(rawYtTitle);
  const titleCandidates = new Set<string>();
  titleCandidates.add(normalizeExactTitle(ytCleaned));
  for (const seg of pipeSegs) {
    titleCandidates.add(normalizeExactTitle(seg));
    if (/\s[-–—]\s|:/.test(seg)) {
      const parts = seg.split(/\s[-–—]\s|:/).map((p) => normalizeExactTitle(p));
      for (const p of parts) {
        if (p) titleCandidates.add(p);
      }
    }
  }
  if (/\s[-–—]\s|:/.test(ytCleaned)) {
    const parts = ytCleaned.split(/\s[-–—]\s|:/).map((p) => normalizeExactTitle(p));
    for (const p of parts) {
      if (p) titleCandidates.add(p);
    }
  }

  if (!titleCandidates.has(candNorm)) {
    return false;
  }

  // 3. Exact artist identity check
  const candArtists = extractCandidateArtists(candidate);
  if (candArtists.length === 0) return false;

  const ytSearchHaystack = `${normalizeText(rawYtTitle)} ${normalizeText(cleanChannelName(ytChannel))}`;
  const artistMatched = candArtists.some((artist) => {
    // Full artist name must appear as a whole phrase in title or channel
    const paddedHaystack = ` ${ytSearchHaystack} `;
    return paddedHaystack.includes(` ${artist} `);
  });
  if (!artistMatched) {
    return false;
  }

  // 4. Exact duration check (tight tolerance ±8s to prevent substituting edits/videos/skits)
  const candDur = Number(candidate.duration || 0);
  if (ytDurationSec <= 0 || candDur <= 0) {
    return false;
  }
  if (Math.abs(ytDurationSec - candDur) > 8) {
    return false;
  }

  return true;
}

export async function verifyAudioStream(url: string): Promise<StreamVerification | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Range: "bytes=0-4095",
        "User-Agent": "Mozilla/5.0",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok && res.status !== 206) {
      return null;
    }

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("audio/") && contentType !== "application/ogg") {
      return null;
    }

    const buf = Buffer.from(await res.arrayBuffer());
    const hasVideoAtom =
      buf.includes("avc1") ||
      buf.includes("hev1") ||
      buf.includes("hvc1") ||
      buf.includes("vp09") ||
      buf.includes("av01") ||
      buf.includes("vide");

    if (hasVideoAtom) {
      return null;
    }

    let container = "unknown";
    let codec = "unknown";
    if (contentType === "audio/mp4" || buf.slice(4, 8).toString("ascii") === "ftyp") {
      container = "mp4";
      codec = buf.includes("mp4a") ? "aac (mp4a)" : buf.includes("opus") ? "opus" : "aac";
    } else if (contentType === "audio/mpeg") {
      container = "mp3";
      codec = "mp3";
    } else if (contentType === "audio/aac") {
      container = "aac";
      codec = "aac";
    } else if (contentType === "audio/webm") {
      container = "webm";
      codec = buf.includes("opus") ? "opus" : "vorbis";
    } else if (contentType === "audio/ogg" || contentType === "application/ogg") {
      container = "ogg";
      codec = buf.includes("OpusHead") ? "opus" : "vorbis";
    }

    return {
      verified: true,
      contentType,
      codec,
      container,
      hasVideoTrack: false,
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function queryMusicCatalog(q: string): Promise<Song[]> {
  const start = Date.now();
  const upstreamRes = await fetchUpstream("/search/songs", {
    q,
    page: "1",
    limit: "10",
  });
  const elapsed = Date.now() - start;

  if (!upstreamRes.ok) {
    const errBody = await upstreamRes.json().catch(() => null);
    const msg = errBody?.message || `Music catalog error (${upstreamRes.status})`;
    console.warn(
      `[MUSIC_CATALOG] status=${upstreamRes.status} durationMs=${elapsed} q="${q}" error="${msg}"`
    );
    const err = new Error(msg) as Error & { code?: ResolveAudioErrorCode };
    err.code = upstreamRes.status === 504 ? "AUDIO_PROVIDER_TIMEOUT" : "PROVIDER_NETWORK_ERROR";
    throw err;
  }

  const payload = await upstreamRes.json().catch(() => null);
  const results: Song[] =
    payload?.data?.results || payload?.results || (Array.isArray(payload?.data) ? payload.data : []);
  const list = Array.isArray(results) ? results : [];

  console.info(
    `[MUSIC_CATALOG] status=200 durationMs=${elapsed} count=${list.length} q="${q}"`
  );
  return list;
}

export async function resolveAuthorizedAudio(params: {
  title: string;
  channelName?: string;
  durationSeconds?: number;
}): Promise<ResolveAudioResult> {
  const start = Date.now();
  const rawTitle = params.title || "";
  const cleaned = cleanPackaging(rawTitle.replace(/\|/g, " "));
  if (!cleaned) {
    return {
      matched: false,
      errorCode: "EXACT_AUDIO_UNAVAILABLE",
      reason: "Exact licensed audio source unavailable",
    };
  }

  const queriesToTry: string[] = [];
  const pushQuery = (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length >= 2 && !queriesToTry.includes(trimmed)) {
      queriesToTry.push(trimmed);
    }
  };

  const pipeSegs = extractPipeSegments(rawTitle);
  if (pipeSegs.length > 0) {
    pushQuery(pipeSegs[0]);
  }
  pushQuery(cleaned);

  const firstSeg = pipeSegs[0] || cleaned;
  if (/\s[-–—]\s|:/.test(firstSeg)) {
    const parts = firstSeg.split(/\s[-–—]\s|:/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      pushQuery(`${parts[1]} ${parts[0]}`);
      pushQuery(parts[1]);
    }
  }

  const cleanChan = cleanChannelName(params.channelName || "");
  if (cleanChan && !firstSeg.toLowerCase().includes(cleanChan.toLowerCase())) {
    pushQuery(`${firstSeg} ${cleanChan}`);
  }

  for (const q of queriesToTry.slice(0, 4)) {
    const results = await queryMusicCatalog(q);
    for (const candidate of results) {
      if (!candidate?.id) continue;
      const audioUrl = getAudioUrl(candidate, "320kbps");
      if (!audioUrl) continue;

      if (
        isExactRecordingMatch(
          candidate,
          rawTitle,
          params.channelName || "",
          params.durationSeconds || 0
        )
      ) {
        const verification = await verifyAudioStream(audioUrl);
        if (!verification) {
          console.warn(
            `[AUDIO_VERIFY] failed url="${audioUrl.slice(0, 60)}" songId=${candidate.id}`
          );
          continue;
        }

        const elapsed = Date.now() - start;
        console.info(
          `[AUDIO_RESOLVE] exactMatch=true durationMs=${elapsed} songId=${candidate.id} title="${candidate.name}" contentType=${verification.contentType} codec="${verification.codec}"`
        );
        return {
          matched: true,
          source: "authorized-audio-catalog",
          song: candidate,
          verification,
        };
      }
    }
  }

  const elapsed = Date.now() - start;
  console.info(
    `[AUDIO_RESOLVE] exactMatch=false durationMs=${elapsed} title="${cleaned}" reason="Exact licensed audio source unavailable"`
  );
  return {
    matched: false,
    errorCode: "EXACT_AUDIO_UNAVAILABLE",
    reason: "Exact licensed audio source unavailable",
  };
}

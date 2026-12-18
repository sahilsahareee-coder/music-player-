import { fetchUpstream } from "@/lib/backend-jiosaavn";
import { Song, getAudioUrl } from "@/lib/api";

const NOISE_PARENS_RE =
  /\((?:official|music|lyric|lyrical|lyrics|audio|video|hd|4k|8k|full|mv|visualizer|live|acoustic|remastered|explicit|hq|from\s|feat\.|ft\.)[^)]*\)/gi;

const NOISE_WORDS_RE =
  /\b(?:official\s+(?:music\s+|lyric\s+)?(?:video|audio)|lyric(?:al)?\s+video|full\s+(?:song|video|audio)|video\s+song|audio\s+(?:only|song)|4k|hd|mv|feat\.?|ft\.?)\b/gi;

const VARIANT_KEYWORDS = [
  "remix",
  "dance mix",
  "lofi",
  "lo-fi",
  "slowed",
  "reverb",
  "mashup",
  "karaoke",
  "instrumental",
  "8d",
  "unplugged",
  "cover",
  "acoustic",
  "live",
];

function cleanSegment(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, " ")
    .replace(NOISE_PARENS_RE, " ")
    .replace(NOISE_WORDS_RE, " ")
    .replace(/^[\s\-–—|:]+|[\s\-–—|:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanYouTubeTitle(rawTitle: string): string {
  const withoutPipes = rawTitle.replace(/\|/g, " ");
  return cleanSegment(withoutPipes);
}

function extractPipeSegments(rawTitle: string): string[] {
  return rawTitle
    .split("|")
    .map((s) => cleanSegment(s))
    .filter((s) => s.length >= 2 && !/^(?:season\s*\d+|episode\s*\d+|coke studio)$/i.test(s));
}

function stripParentheticals(str: string): string {
  return str
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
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

function tokenize(str: string): Set<string> {
  return new Set(
    str
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

function scoreCandidate(
  candidate: Song,
  ytTitleClean: string,
  ytChannel: string,
  ytDurationSec: number
): number {
  const candName = (candidate.name || "").toLowerCase();
  const candStripped = stripParentheticals(candidate.name || "").toLowerCase();
  const ytLower = ytTitleClean.toLowerCase();
  const ytStripped = stripParentheticals(ytTitleClean).toLowerCase();

  const ytTokens = tokenize(ytStripped || ytTitleClean);
  const candTokens = tokenize(candStripped || candidate.name || "");
  if (ytTokens.size === 0 || candTokens.size === 0) return 0;

  let overlap = 0;
  for (const t of candTokens) {
    if (ytTokens.has(t)) overlap++;
  }
  const titleScore = overlap / Math.max(candTokens.size, 1);

  const exactBonus =
    (candName && (ytLower.includes(candName) || candName.includes(ytLower))) ||
    (candStripped && ytStripped && (ytStripped.includes(candStripped) || candStripped.includes(ytStripped)))
      ? 0.25
      : 0;

  const candArtists = [
    candidate.primaryArtists || "",
    ...(Array.isArray(candidate.artists) ? candidate.artists.map((a) => a.name || "") : []),
  ]
    .join(" ")
    .toLowerCase();
  const artistTokens = tokenize(candArtists);
  const cleanChan = cleanChannelName(ytChannel).toLowerCase();
  let artistBonus = 0;
  for (const at of artistTokens) {
    if (ytLower.includes(at) || cleanChan.includes(at)) {
      artistBonus = 0.2;
      break;
    }
  }

  let durationScore = 0;
  const candDur = Number(candidate.duration || 0);
  if (ytDurationSec > 0 && candDur > 0) {
    const diff = Math.abs(ytDurationSec - candDur);
    if (diff <= 10) durationScore = 0.2;
    else if (diff <= 25) durationScore = 0.1;
    else if (diff > 90) durationScore = -0.1;
  }

  // Penalize remixes/covers/lofi variants when the YouTube title does not ask for them
  let variantPenalty = 0;
  for (const kw of VARIANT_KEYWORDS) {
    if (candName.includes(kw) && !ytLower.includes(kw)) {
      variantPenalty = -0.25;
      break;
    }
  }

  return titleScore + exactBonus + artistBonus + durationScore + variantPenalty;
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
    console.warn(
      `[MUSIC_CATALOG] status=${upstreamRes.status} durationMs=${elapsed} q="${q}" error="${errBody?.message || "upstream_error"}"`
    );
    throw new Error(errBody?.message || `Music catalog error (${upstreamRes.status})`);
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

export interface ResolveAudioResult {
  matched: boolean;
  source?: "music-catalog";
  song?: Song;
  reason?: string;
}

export async function resolveAuthorizedAudio(params: {
  title: string;
  channelName?: string;
  durationSeconds?: number;
}): Promise<ResolveAudioResult> {
  const start = Date.now();
  const rawTitle = params.title || "";
  const cleaned = cleanYouTubeTitle(rawTitle);
  if (!cleaned) {
    return { matched: false, reason: "Invalid song title." };
  }

  const queriesToTry: string[] = [];
  const pushQuery = (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length >= 2 && !queriesToTry.includes(trimmed)) {
      queriesToTry.push(trimmed);
    }
  };

  const pipeSegments = extractPipeSegments(rawTitle);
  if (pipeSegments.length > 0) {
    pushQuery(pipeSegments[0]);
  }
  pushQuery(cleaned);
  const stripped = stripParentheticals(cleaned);
  pushQuery(stripped);

  for (const seg of pipeSegments.slice(1, 3)) {
    pushQuery(seg);
  }

  const firstSeg = pipeSegments[0] || cleaned;
  if (/\s[-–—]\s/.test(firstSeg)) {
    const parts = firstSeg
      .split(/\s[-–—]\s/)
      .map((p) => stripParentheticals(p.trim()))
      .filter(Boolean);
    if (parts.length >= 2) {
      pushQuery(parts[1]);
      pushQuery(parts[0]);
      pushQuery(`${parts[1]} ${parts[0]}`);
    }
  }

  const cleanChan = cleanChannelName(params.channelName || "");
  if (cleanChan && !firstSeg.toLowerCase().includes(cleanChan.toLowerCase())) {
    pushQuery(`${stripParentheticals(firstSeg)} ${cleanChan}`);
  }

  let bestSong: Song | null = null;
  let bestScore = 0;

  for (const q of queriesToTry.slice(0, 6)) {
    const results = await queryMusicCatalog(q);
    for (const candidate of results) {
      if (!candidate?.id) continue;
      const audioUrl = getAudioUrl(candidate, "320kbps");
      if (!audioUrl) continue;

      const score = scoreCandidate(
        candidate,
        cleaned,
        params.channelName || "",
        params.durationSeconds || 0
      );
      if (score > bestScore) {
        bestScore = score;
        bestSong = candidate;
      }
    }
    if (bestSong && bestScore >= 0.85) break;
  }

  const elapsed = Date.now() - start;
  if (bestSong && bestScore >= 0.5) {
    console.info(
      `[AUDIO_RESOLVE] matched=true source=music-catalog durationMs=${elapsed} score=${bestScore.toFixed(2)} songId=${bestSong.id} title="${bestSong.name}"`
    );
    return {
      matched: true,
      source: "music-catalog",
      song: bestSong,
    };
  }

  console.info(
    `[AUDIO_RESOLVE] matched=false durationMs=${elapsed} bestScore=${bestScore.toFixed(2)} title="${cleaned}"`
  );
  return {
    matched: false,
    reason: "Audio-only stream is unavailable for this track.",
  };
}

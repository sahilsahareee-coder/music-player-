import { fetchUpstream } from "@/lib/backend-jiosaavn";
import { Song, getAudioUrl } from "@/lib/api";

function cleanYouTubeTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\((?:official|music|lyric|lyrics|audio|video|hd|4k|8k|full|mv|visualizer|live|acoustic|remastered|explicit)[^)]*\)/gi, " ")
    .replace(/\|.*$/g, " ")
    .replace(/\b(?:official\s+(?:music\s+)?video|lyric\s+video|full\s+song|audio\s+only|4k|hd|mv)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(str: string): Set<string> {
  return new Set(
    str
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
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
  const ytLower = ytTitleClean.toLowerCase();

  const ytTokens = tokenize(ytTitleClean);
  const candTokens = tokenize(candidate.name || "");
  if (ytTokens.size === 0 || candTokens.size === 0) return 0;

  let overlap = 0;
  for (const t of candTokens) {
    if (ytTokens.has(t)) overlap++;
  }
  const titleScore = overlap / Math.max(candTokens.size, 1);

  const exactBonus =
    ytLower.includes(candName) || candName.includes(ytLower) ? 0.25 : 0;

  const candArtists = (candidate.primaryArtists || "").toLowerCase();
  const artistTokens = tokenize(candArtists);
  let artistBonus = 0;
  for (const at of artistTokens) {
    if (ytLower.includes(at) || ytChannel.toLowerCase().includes(at)) {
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
    else if (diff > 60) durationScore = -0.2;
  }

  return titleScore + exactBonus + artistBonus + durationScore;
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
  const cleaned = cleanYouTubeTitle(params.title || "");
  if (!cleaned) {
    return { matched: false, reason: "Invalid song title." };
  }

  const queriesToTry = [cleaned];
  if (cleaned.includes(" - ")) {
    const primary = cleaned.split(" - ")[0].trim();
    if (primary.length >= 2 && primary !== cleaned) {
      queriesToTry.push(primary);
    }
  }

  let bestSong: Song | null = null;
  let bestScore = 0;

  for (const q of queriesToTry) {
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
    if (bestSong && bestScore >= 0.7) break;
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
    reason: "No confident direct audio match; using official YouTube playback.",
  };
}

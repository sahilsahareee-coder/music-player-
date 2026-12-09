import { decodeHtmlEntities } from "./search";

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsData {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
  source: "lrclib" | "saavn" | "none";
}

/**
 * Parse LRC-formatted synchronized lyrics into sorted LyricLine entries.
 * Supports [mm:ss.xx], [mm:ss.xxx], [mm:ss], and multi-timestamp lines.
 */
export function parseLrc(lrc: string): LyricLine[] {
  if (!lrc || typeof lrc !== "string") return [];

  const lines = lrc.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    timeTagRegex.lastIndex = 0;

    while ((match = timeTagRegex.exec(rawLine)) !== null) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracStr = match[3] || "0";
      const frac =
        fracStr.length === 3
          ? parseInt(fracStr, 10) / 1000
          : fracStr.length === 2
          ? parseInt(fracStr, 10) / 100
          : parseInt(fracStr, 10) / 10;

      if (!Number.isNaN(minutes) && !Number.isNaN(seconds)) {
        timestamps.push(minutes * 60 + seconds + frac);
      }
    }

    if (timestamps.length === 0) continue;

    const text = decodeHtmlEntities(rawLine.replace(timeTagRegex, "").trim());
    for (const time of timestamps) {
      parsed.push({ time, text });
    }
  }

  parsed.sort((a, b) => a.time - b.time);

  // Remove leading/consecutive empty instrumental lines unless they are the only content
  const filtered: LyricLine[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    if (!item.text) {
      // Keep an empty line as a visual/instrumental pause only if followed by another line > 4s later
      const next = parsed[i + 1];
      if (next && next.time - item.time >= 4 && filtered.length > 0) {
        filtered.push({ time: item.time, text: "•••" });
      }
      continue;
    }
    filtered.push(item);
  }

  return filtered;
}

/**
 * Find the active lyric line index for a given playback time (in seconds).
 * Uses a small 0.15s lookahead so highlights feel responsive to audio.
 */
export function getActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (!lines.length || currentTime < 0) return -1;

  const target = currentTime + 0.15;
  let low = 0;
  let high = lines.length - 1;
  let active = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= target) {
      active = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return active;
}

/**
 * Clean song title for lyrics lookup (removes movie/soundtrack suffixes, feat tags, etc.).
 */
export function cleanTrackTitle(title?: string | null): string {
  const decoded = decodeHtmlEntities(title || "").replace(/\s+/g, " ").trim();
  const cleaned = decoded
    .replace(/\s*\(From\s+["']?[^)]+["']?\)/gi, "")
    .replace(/\s*\[From\s+[^\]]+\]/gi, "")
    .replace(/\s*\((?:feat\.?|ft\.?|with)\s+[^)]+\)/gi, "")
    .replace(/\s*\[(?:feat\.?|ft\.?|with)\s+[^\]]+\]/gi, "")
    .replace(/\s*-\s*(?:Single|Remix|Live|Acoustic|Unplugged|Lo-?Fi).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || decoded;
}

/**
 * Extract primary artist name for lyrics lookup.
 */
export function cleanArtistName(artist?: string | null): string {
  const decoded = decodeHtmlEntities(artist || "");
  const first = decoded.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0] || decoded;
  return first.replace(/\s+/g, " ").trim();
}

/**
 * Extract all individual artist names from a comma/ampersand/feat-separated string.
 */
export function extractAllArtists(artist?: string | null): string[] {
  const decoded = decodeHtmlEntities(artist || "");
  if (!decoded) return [];
  return decoded
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)
    .map((a) => a.replace(/\s+/g, " ").trim())
    .filter((a) => a.length > 1);
}

/**
 * Normalize plain lyrics text (convert HTML <br> tags, decode entities, collapse excessive blank lines).
 */
export function normalizePlainLyrics(text?: string | null): string {
  if (!text || typeof text !== "string") return "";
  return decodeHtmlEntities(text.replace(/<br\s*\/?>/gi, "\n"))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

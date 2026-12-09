import type { Song, Artist, Album, Playlist } from "./api";

/**
 * Normalize a search query by trimming and collapsing repeated whitespace.
 */
export function normalizeQuery(q: string): string {
  return (q || "").trim().replace(/\s+/g, " ");
}

/**
 * Decode common HTML entities returned by music metadata APIs.
 */
export function decodeHtmlEntities(text?: string | null): string {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * Extract a clean comma-separated primary artist string from any API shape.
 */
export function extractArtistNames(item: any): string {
  if (!item) return "";
  if (typeof item.primaryArtists === "string" && item.primaryArtists.trim()) {
    return decodeHtmlEntities(item.primaryArtists.trim());
  }
  if (Array.isArray(item.primaryArtists) && item.primaryArtists.length > 0) {
    return item.primaryArtists
      .map((a: any) => decodeHtmlEntities(typeof a === "string" ? a : a?.name))
      .filter(Boolean)
      .join(", ");
  }
  if (Array.isArray(item.artists?.primary) && item.artists.primary.length > 0) {
    return item.artists.primary
      .map((a: any) => decodeHtmlEntities(a?.name))
      .filter(Boolean)
      .join(", ");
  }
  if (Array.isArray(item.artists) && item.artists.length > 0) {
    return item.artists
      .map((a: any) => decodeHtmlEntities(typeof a === "string" ? a : a?.name))
      .filter(Boolean)
      .join(", ");
  }
  if (typeof item.subtitle === "string" && item.subtitle.trim()) {
    return decodeHtmlEntities(item.subtitle.trim());
  }
  return "";
}

/**
 * Extract an array from various upstream API response shapes:
 * - `[...]`
 * - `{ results: [...] }`
 * - `{ [key]: { results: [...] } }`
 * - `{ [key]: [...] }`
 */
export function extractArray(data: any, key?: string): any[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (key) {
    const nested = data[key];
    if (Array.isArray(nested)) return nested;
    if (Array.isArray(nested?.results)) return nested.results;
  }
  if (Array.isArray(data.results)) return data.results;
  return [];
}

export function normalizeSong(raw: any): Song | null {
  if (!raw || !raw.id) return null;
  const name = decodeHtmlEntities(raw.name || raw.title || "");
  if (!name) return null;

  const primaryArtists = extractArtistNames(raw);
  const albumName = decodeHtmlEntities(raw.album?.name || raw.album?.title || "");

  return {
    ...raw,
    id: String(raw.id),
    name,
    type: "song",
    primaryArtists,
    album: raw.album
      ? {
          ...raw.album,
          id: String(raw.album.id || ""),
          name: albumName,
        }
      : undefined,
  };
}

export function normalizeArtist(raw: any): Artist | null {
  if (!raw || !raw.id) return null;
  const name = decodeHtmlEntities(raw.name || raw.title || "");
  if (!name) return null;
  return {
    ...raw,
    id: String(raw.id),
    name,
    type: "artist",
  };
}

export function normalizeAlbum(raw: any): Album | null {
  if (!raw || !raw.id) return null;
  const name = decodeHtmlEntities(raw.name || raw.title || "");
  if (!name) return null;
  return {
    ...raw,
    id: String(raw.id),
    name,
    type: "album",
    primaryArtists: extractArtistNames(raw),
    subtitle: decodeHtmlEntities(raw.subtitle || ""),
  };
}

export function normalizePlaylist(raw: any): Playlist | null {
  if (!raw || !raw.id) return null;
  const name = decodeHtmlEntities(raw.name || raw.title || "");
  if (!name) return null;
  return {
    ...raw,
    id: String(raw.id),
    name,
    type: "playlist",
    subtitle: decodeHtmlEntities(raw.subtitle || ""),
  };
}

export function dedupeById<T extends { id?: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    const id = String(item.id);
    if (!seen.has(id)) {
      seen.add(id);
      out.push(item);
    }
  }
  return out;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Bounded Levenshtein distance for minor spelling variations.
 */
function editDistanceWithin(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return false;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length] <= maxDist;
}

/**
 * Score how well `text` matches `query` (0 = no match, higher = better match).
 * Supports exact, prefix, substring, multi-word, and minor spelling variations.
 */
export function scoreMatch(text: string, query: string): number {
  const normText = normalizeForMatch(text);
  const normQuery = normalizeForMatch(query);
  if (!normText || !normQuery) return 0;

  if (normText === normQuery) return 100;
  if (normText.startsWith(normQuery)) return 85;
  if (normText.includes(` ${normQuery}`)) return 75;
  if (normText.includes(normQuery)) return 65;

  const queryTokens = normQuery.split(" ").filter(Boolean);
  const textTokens = normText.split(" ").filter(Boolean);
  if (queryTokens.length === 0) return 0;

  let matchedTokens = 0;
  let fuzzyTokens = 0;

  for (const qt of queryTokens) {
    if (textTokens.some((tt) => tt === qt || tt.startsWith(qt)) || normText.includes(qt)) {
      matchedTokens++;
    } else if (
      qt.length >= 4 &&
      textTokens.some((tt) => tt.length >= 4 && editDistanceWithin(tt, qt, qt.length >= 6 ? 2 : 1))
    ) {
      fuzzyTokens++;
    }
  }

  if (matchedTokens === queryTokens.length) return 55;
  if (matchedTokens + fuzzyTokens === queryTokens.length) return 40;
  if (matchedTokens > 0) return 20 + Math.round((matchedTokens / queryTokens.length) * 15);
  if (fuzzyTokens > 0) return 12;

  return 0;
}

/**
 * Rank and deduplicate songs by relevance to the query across title, artist, and album.
 */
export function rankSongs(songs: Song[], query: string): Song[] {
  const deduped = dedupeById(songs);
  const normQ = normalizeForMatch(query);
  if (!normQ) return deduped;

  const scored = deduped.map((song, idx) => {
    const titleScore = scoreMatch(song.name || "", query) * 1.4;
    const artistScore = scoreMatch(song.primaryArtists || "", query) * 1.1;
    const albumScore = scoreMatch(song.album?.name || "", query) * 0.8;
    const combinedScore = scoreMatch(
      `${song.name || ""} ${song.primaryArtists || ""} ${song.album?.name || ""}`,
      query
    );
    const total = Math.max(titleScore, artistScore, albumScore, combinedScore);
    return { song, total, idx };
  });

  scored.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.idx - b.idx;
  });

  return scored.map((s) => s.song);
}

/**
 * Extract structured artist entries `{ id?, name }` for clickable artist navigation.
 */
export function extractArtistLinks(item: any): Array<{ id?: string; name: string }> {
  if (!item) return [];
  const rawList: any[] = [];

  if (Array.isArray(item.artists?.primary)) rawList.push(...item.artists.primary);
  else if (Array.isArray(item.artists)) rawList.push(...item.artists);
  else if (Array.isArray(item.primaryArtists)) rawList.push(...item.primaryArtists);

  if (rawList.length > 0) {
    const seen = new Set<string>();
    const out: Array<{ id?: string; name: string }> = [];
    for (const a of rawList) {
      const name = decodeHtmlEntities(typeof a === "string" ? a : a?.name || "").trim();
      if (!name) continue;
      const key = `${a?.id || ""}:${name.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ id: a?.id ? String(a.id) : undefined, name });
      }
    }
    if (out.length > 0) return out;
  }

  const str = extractArtistNames(item);
  if (!str) return [];
  return str
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({ name }));
}

/**
 * Check whether a song belongs to the given artist (primary, featured, or collaboration),
 * preferring exact artist ID matching and only falling back to exact name token matching
 * when no structured artist IDs are present.
 */
export function songBelongsToArtist(
  rawSong: any,
  artistId: string,
  artistName: string
): boolean {
  if (!rawSong) return false;
  const targetId = String(artistId).trim();
  const targetName = normalizeQuery(decodeHtmlEntities(artistName)).toLowerCase();

  const candidateArrays: any[][] = [];
  if (Array.isArray(rawSong.artists?.primary)) candidateArrays.push(rawSong.artists.primary);
  if (Array.isArray(rawSong.artists?.featured)) candidateArrays.push(rawSong.artists.featured);
  if (Array.isArray(rawSong.artists?.all)) candidateArrays.push(rawSong.artists.all);
  if (Array.isArray(rawSong.artists)) candidateArrays.push(rawSong.artists);
  if (Array.isArray(rawSong.primaryArtists)) candidateArrays.push(rawSong.primaryArtists);

  const structuredEntries = candidateArrays.flat().filter(Boolean);
  const entriesWithId = structuredEntries.filter((a: any) => a && typeof a === "object" && a.id);

  if (entriesWithId.length > 0) {
    return entriesWithId.some((a: any) => String(a.id) === targetId);
  }

  if (!targetName) return false;
  const namesStr = extractArtistNames(rawSong).toLowerCase();
  const tokens = namesStr
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map((t) => normalizeQuery(t))
    .filter(Boolean);
  return tokens.includes(targetName);
}

/**
 * Filter and rank offline downloaded songs against a search query.
 */
export function filterOfflineSongs(
  records: Array<{ song: Song }>,
  query: string
): Song[] {
  const cleanQ = normalizeQuery(query);
  if (!cleanQ) return [];

  const matched: Array<{ song: Song; score: number }> = [];
  for (const rec of records) {
    const s = rec?.song;
    if (!s || !s.id) continue;
    const combined = `${s.name || ""} ${s.primaryArtists || ""} ${s.album?.name || ""} ${s.language || ""}`;
    const score = Math.max(
      scoreMatch(s.name || "", cleanQ) * 1.4,
      scoreMatch(s.primaryArtists || "", cleanQ) * 1.1,
      scoreMatch(s.album?.name || "", cleanQ) * 0.8,
      scoreMatch(combined, cleanQ)
    );
    if (score > 0) {
      matched.push({ song: s, score });
    }
  }

  matched.sort((a, b) => b.score - a.score);
  return dedupeById(matched.map((m) => m.song));
}

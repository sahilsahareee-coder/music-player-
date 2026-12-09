import { DEFAULT_MODULES } from "./defaultMusic";
import { saveCachedEntity, getCachedEntity, OfflineEntityType } from "./offlineStorage";
import { LyricsData, normalizePlainLyrics } from "./lyrics";
import { extractArtistNames } from "./search";

export interface ImageQuality {
  quality: string;
  url: string;
}

export interface DownloadUrlQuality {
  quality: string;
  url: string;
}

export interface Song {
  id: string;
  name: string;
  type?: string;
  year?: string;
  duration?: number;
  language?: string;
  playCount?: number;
  album?: {
    id: string;
    name: string;
    url?: string;
  };
  artists?: Array<{
    id: string;
    name: string;
    image?: ImageQuality[];
  }>;
  primaryArtists?: string;
  image?: ImageQuality[];
  url?: string;
  downloadUrl?: DownloadUrlQuality[];
  hasLyrics?: boolean;
}

export interface Album {
  id: string;
  name: string;
  type?: string;
  year?: string;
  language?: string;
  songCount?: number;
  primaryArtists?: string;
  subtitle?: string;
  image?: ImageQuality[];
  url?: string;
  songs?: Song[];
}

export interface Playlist {
  id: string;
  name: string;
  type?: string;
  language?: string;
  songCount?: number;
  subtitle?: string;
  image?: ImageQuality[];
  url?: string;
  songs?: Song[];
}

export interface Artist {
  id: string;
  name: string;
  type?: string;
  image?: ImageQuality[];
  bio?: string;
  followerCount?: number;
  topSongs?: Song[];
  topAlbums?: Album[];
}

const DEFAULT_ARTWORK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#1a1a24"/><text x="50%" y="52%" font-size="120" text-anchor="middle" dominant-baseline="middle" fill="#3a3a4a">♪</text></svg>'
  );

const REMOTE_API_BASE = "https://saaz-next.vercel.app/api";

function getApiBase(): string {
  if (typeof window === "undefined") {
    return process.env.NEXT_PUBLIC_API_URL || REMOTE_API_BASE;
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  const cap = (window as any).Capacitor;
  const isNative = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  if (!isNative && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    return `${window.location.origin}/api`;
  }
  return REMOTE_API_BASE;
}

async function nativeHttp(targetUrl: string): Promise<any> {
  if (typeof window === "undefined") return null;
  try {
    const cap = (window as any).Capacitor;
    const httpPlugin = cap?.Plugins?.CapacitorHttp || (window as any).CapacitorHttp;
    if (httpPlugin && typeof httpPlugin.request === "function") {
      const res = await httpPlugin.request({
        method: "GET",
        url: targetUrl,
        headers: { Accept: "application/json" },
      });
      let data = res.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {}
      }
      return data;
    }
  } catch (e) {
    // ignore and fall back
  }
  return null;
}

async function req(endpoint: string, params?: Record<string, any>, externalSignal?: AbortSignal) {
  if (externalSignal?.aborted) {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    throw abortErr;
  }

  const base = getApiBase();
  const url = new URL(base + endpoint);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    });
  }

  // 1. Try native Capacitor HTTP on Android (completely bypasses browser CORS)
  try {
    const nativeRes = await nativeHttp(url.toString());
    if (externalSignal?.aborted) {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    if (nativeRes) {
      if (nativeRes.success !== false && nativeRes.data) {
        if (endpoint === "/modules" && typeof window !== "undefined") {
          try {
            localStorage.setItem("chill:cached_modules", JSON.stringify(nativeRes.data));
          } catch {}
        }
        return nativeRes.data;
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    console.warn("Native HTTP failed, trying standard fetch:", err);
  }

  // 2. Standard fetch fallback
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 8000);

  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);

    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      throw new Error(json.message || `Request failed (${res.status})`);
    }

    if (endpoint === "/modules" && json.data && typeof window !== "undefined") {
      try {
        localStorage.setItem("chill:cached_modules", JSON.stringify(json.data));
      } catch {}
    }

    return json.data;
  } catch (err: any) {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);

    if (externalSignal?.aborted && !timedOut) {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    }

    // If offline or request failed on modules, return cached or embedded DEFAULT_MODULES
    if (endpoint === "/modules") {
      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem("chill:cached_modules");
          if (cached) {
            return JSON.parse(cached);
          }
        } catch {}
      }
      return DEFAULT_MODULES;
    }

    throw new Error(timedOut ? "Network timeout" : err.message || "Request failed");
  }
}

async function reqWithEntityCache<T = any>(
  cacheKey: string,
  entityType: OfflineEntityType,
  endpoint: string,
  params?: Record<string, any>,
  signal?: AbortSignal
): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const cached = await getCachedEntity<T>(cacheKey);
    if (cached) return cached;
  }

  try {
    const data = await req(endpoint, params, signal);
    if (data) {
      saveCachedEntity(cacheKey, entityType, data);
    }
    return data;
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    const cached = await getCachedEntity<T>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

export const api = {
  modules: async () => {
    try {
      const data = await req("/modules");
      if (data && (data.trending || data.charts)) {
        return data;
      }
    } catch {}
    return DEFAULT_MODULES;
  },
  search: (q: string, signal?: AbortSignal) => req("/search", { q }, signal),
  searchSongs: (q: string, page = 1, limit = 40, signal?: AbortSignal) =>
    req("/search/songs", { q, page, limit }, signal),
  searchAlbums: (q: string, page = 1, limit = 40, signal?: AbortSignal) =>
    req("/search/albums", { q, page, limit }, signal),
  searchArtists: (q: string, page = 1, limit = 40, signal?: AbortSignal) =>
    req("/search/artists", { q, page, limit }, signal),
  searchPlaylists: (q: string, page = 1, limit = 40, signal?: AbortSignal) =>
    req("/search/playlists", { q, page, limit }, signal),
  song: (id: string) => req(`/song/${id}`),
  album: (id: string) => reqWithEntityCache<any>(`album:${id}`, "album", `/album/${id}`),
  playlist: (id: string) => reqWithEntityCache<any>(`playlist:${id}`, "playlist", `/playlist/${id}`),
  artist: (id: string, signal?: AbortSignal) =>
    reqWithEntityCache<any>(`artist:${id}`, "artist", `/artist/${id}`, undefined, signal),
  artistSongs: (id: string, page = 1, sortBy = "popularity", sortOrder = "desc", signal?: AbortSignal) =>
    reqWithEntityCache<any>(
      `artist_songs:${id}:${page}:${sortBy}:${sortOrder}`,
      "artist_songs",
      `/artist/${id}/songs`,
      { page, sortBy, sortOrder },
      signal
    ),
  artistAlbums: (id: string, page = 1, signal?: AbortSignal) =>
    reqWithEntityCache<any>(`artist_albums:${id}:${page}`, "artist_albums", `/artist/${id}/albums`, { page }, signal),
  lyrics: (id: string) => req(`/lyrics/${id}`),
  songLyrics: async (song: Song, signal?: AbortSignal): Promise<LyricsData> => {
    try {
      const data = await req(
        "/lyrics",
        {
          id: song.id,
          track: song.name,
          artist: extractArtistNames(song) || song.primaryArtists || "",
          album: song.album?.name || "",
          duration: song.duration ? Math.round(song.duration) : undefined,
        },
        signal
      );
      if (data && typeof data === "object") {
        return {
          syncedLyrics: data.syncedLyrics || null,
          plainLyrics: data.plainLyrics || null,
          instrumental: Boolean(data.instrumental),
          source: data.source || "none",
        };
      }
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      // Fallback for native Capacitor builds where /api/lyrics may not exist on remote host
      try {
        const legacy = await req(`/lyrics/${song.id}`, undefined, signal);
        const raw = legacy?.lyrics;
        const normalized = normalizePlainLyrics(raw);
        if (normalized) {
          return {
            syncedLyrics: null,
            plainLyrics: normalized,
            instrumental: false,
            source: "saavn",
          };
        }
      } catch (fallbackErr: any) {
        if (fallbackErr?.name === "AbortError") throw fallbackErr;
      }
    }

    return {
      syncedLyrics: null,
      plainLyrics: null,
      instrumental: false,
      source: "none",
    };
  },
};

export function getImage(item: any, quality = "500x500"): string {
  const images = item?.image;
  if (Array.isArray(images) && images.length > 0) {
    const match = images.find((i) => i.quality === quality);
    return match ? match.url : images[images.length - 1].url;
  }
  return DEFAULT_ARTWORK;
}

export function getAudioUrl(song: any, quality = "320kbps"): string | null {
  const urls = song?.downloadUrl;
  if (Array.isArray(urls) && urls.length > 0) {
    const match = urls.find((u) => u.quality === quality);
    return match ? match.url : urls[urls.length - 1].url;
  }
  return null;
}

export function formatTime(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || isNaN(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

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

const DEFAULT_ARTWORK = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#1a1a24"/><text x="50%" y="52%" font-size="120" text-anchor="middle" dominant-baseline="middle" fill="#3a3a4a">♪</text></svg>'
);

function getApiBase(): string {
  if (typeof window === "undefined") {
    return process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000/api";
  }
  // Check if running in Capacitor native app or static host without local /api backend
  const isCapacitor =
    window.location.protocol === "capacitor:" ||
    window.location.protocol === "file:" ||
    (window.location.hostname === "localhost" && window.location.port !== "3000");

  if (isCapacitor) {
    return "https://saaz-next.vercel.app/api";
  }
  return window.location.origin + "/api";
}

async function req(endpoint: string, params?: Record<string, any>) {
  const url = new URL(getApiBase() + endpoint);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    });
  }

  const res = await fetch(url.toString());
  const json = await res.json().catch(() => ({}));

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }
  return json.data;
}

export const api = {
  modules: () => req("/modules"),
  search: (q: string) => req("/search", { q }),
  searchSongs: (q: string, page = 1, limit = 40) => req("/search/songs", { q, page, limit }),
  searchAlbums: (q: string, page = 1, limit = 40) => req("/search/albums", { q, page, limit }),
  searchArtists: (q: string, page = 1, limit = 40) => req("/search/artists", { q, page, limit }),
  searchPlaylists: (q: string, page = 1, limit = 40) => req("/search/playlists", { q, page, limit }),
  song: (id: string) => req(`/song/${id}`),
  album: (id: string) => req(`/album/${id}`),
  playlist: (id: string) => req(`/playlist/${id}`),
  artist: (id: string) => req(`/artist/${id}`),
  lyrics: (id: string) => req(`/lyrics/${id}`),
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

import { Song } from "./api";
import { CustomPlaylist } from "@/context/LibraryContext";
import { decodeHtmlEntities, extractArtistNames } from "./search";

export interface ExportedPlaylistPayload {
  format: "chill-music-playlist";
  version: 1;
  exportedAt: string;
  name: string;
  tracks: Song[];
}

export function exportPlaylistToJson(playlist: CustomPlaylist): string {
  const payload: ExportedPlaylistPayload = {
    format: "chill-music-playlist",
    version: 1,
    exportedAt: new Date().toISOString(),
    name: playlist.name,
    tracks: playlist.songs,
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadPlaylistJsonFile(playlist: CustomPlaylist): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const json = exportPlaylistToJson(playlist);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const safeName =
    playlist.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "playlist";

  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.chill.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type PlaylistImportResult =
  | { valid: true; name: string; tracks: Song[] }
  | { valid: false; error: string };

export function parseAndValidatePlaylistJson(rawText: string): PlaylistImportResult {
  if (!rawText || typeof rawText !== "string") {
    return { valid: false, error: "File is empty." };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: "Invalid JSON file format." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { valid: false, error: "Invalid playlist structure." };
  }

  const rawName = typeof parsed.name === "string" ? parsed.name.trim() : "";
  if (!rawName) {
    return { valid: false, error: "Playlist is missing a valid name." };
  }

  const rawTracks = Array.isArray(parsed.tracks)
    ? parsed.tracks
    : Array.isArray(parsed.songs)
    ? parsed.songs
    : null;

  if (!rawTracks) {
    return { valid: false, error: "Playlist is missing a tracks array." };
  }

  const validTracks: Song[] = [];
  for (const item of rawTracks) {
    if (!item || typeof item !== "object") continue;
    const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : "";
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!id || !name) continue;

    validTracks.push({
      ...item,
      id,
      name,
    });
  }

  if (rawTracks.length > 0 && validTracks.length === 0) {
    return {
      valid: false,
      error: "No valid tracks found in playlist (each track requires id and name).",
    };
  }

  return {
    valid: true,
    name: rawName.slice(0, 80),
    tracks: validTracks,
  };
}

export function formatPlaylistDetailsText(playlist: CustomPlaylist): string {
  const header = `${playlist.name} (${playlist.songs.length} track${
    playlist.songs.length === 1 ? "" : "s"
  })`;
  const lines = playlist.songs.map((s, idx) => {
    const title = decodeHtmlEntities(s.name);
    const artist = extractArtistNames(s) || decodeHtmlEntities(s.album?.name || "");
    return artist ? `${idx + 1}. ${title} — ${artist}` : `${idx + 1}. ${title}`;
  });
  return [header, "", ...lines].join("\n");
}

export async function sharePlaylistNativeOrCopy(
  playlist: CustomPlaylist
): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const text = formatPlaylistDetailsText(playlist);

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: `${playlist.name} — Chill Music Playlist`,
        text,
      });
      return "shared";
    } catch (err: any) {
      if (err?.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to clipboard fallback if Web Share fails
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return "copied";
    } catch {
      return "failed";
    }
  }

  return "failed";
}

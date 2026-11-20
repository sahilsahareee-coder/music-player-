export function encodePlaylist(name: string, ids: string[]): string {
  try {
    const json = JSON.stringify({ n: name || "Playlist", i: ids });
    return btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  } catch (e) {
    return "";
  }
}

export function decodePlaylist(hash: string): { name: string; ids: string[] } | null {
  try {
    const base64 = hash.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(base64)));
    const parsed = JSON.parse(json);
    return {
      name: parsed.n || "Shared playlist",
      ids: Array.isArray(parsed.i) ? parsed.i.filter(Boolean) : [],
    };
  } catch (e) {
    return null;
  }
}

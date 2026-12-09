# API Request Examples (cURL & JavaScript)

Replace `http://localhost:3000/api` with your deployed app URL (or `https://saaz-next.vercel.app/api` for the upstream API directly).

---

## 1. Home Discovery Modules
```bash
curl -s "http://localhost:3000/api/modules" \
  -H "Accept: application/json"
```

## 2. Global Search
```bash
curl -s "http://localhost:3000/api/search?q=Arijit%20Singh" \
  -H "Accept: application/json"
```

## 3. Search Songs (Paginated)
```bash
curl -s "http://localhost:3000/api/search/songs?q=Believer&page=1&limit=20" \
  -H "Accept: application/json"
```

## 4. Search Artists / Albums / Playlists
```bash
curl -s "http://localhost:3000/api/search/artists?q=Pritam&page=1&limit=10"
curl -s "http://localhost:3000/api/search/albums?q=Aashiqui%202&page=1&limit=10"
curl -s "http://localhost:3000/api/search/playlists?q=Bollywood%20Hits&page=1&limit=10"
```

## 5. Song Details (Get Stream `downloadUrl[]`)
```bash
curl -s "http://localhost:3000/api/song/SONG_ID" \
  -H "Accept: application/json"
```

## 6. Artist Details, Songs & Albums
```bash
curl -s "http://localhost:3000/api/artist/459320"
curl -s "http://localhost:3000/api/artist/459320/songs?page=1&sortBy=popularity&sortOrder=desc"
curl -s "http://localhost:3000/api/artist/459320/albums?page=1"
```

## 7. Album & Playlist Details
```bash
curl -s "http://localhost:3000/api/album/ALBUM_ID"
curl -s "http://localhost:3000/api/playlist/PLAYLIST_ID"
```

## 8. Lyrics
```bash
curl -s "http://localhost:3000/api/lyrics/SONG_ID"
```

## 9. Download Audio File via Proxy
```bash
curl -L "http://localhost:3000/api/download?url=https%3A%2F%2Faac.saavncdn.com%2Fexample.mp4&name=song.m4a" \
  -o song.m4a
```

---

## JavaScript / TypeScript Fetch Example
```ts
const BASE_URL = "http://localhost:3000/api";

async function searchSongs(query: string, page = 1, limit = 25) {
  const url = new URL(`${BASE_URL}/search/songs`);
  url.searchParams.set("q", query);
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });
  const json = await res.json();
  if (!res.ok || json.success === false) {
    throw new Error(json.message || "Search failed");
  }
  return json.data;
}
```

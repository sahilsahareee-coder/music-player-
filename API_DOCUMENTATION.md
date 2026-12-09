# Chill Music — Complete API Documentation

This document catalogs every API, external service, and client-side persistence layer discovered in the Chill Music Next.js codebase.

> **Important Security & Verification Notes**
> - No private credentials, passwords, or secret keys are included in this documentation.
> - Live endpoint reachability, CORS headers from external domains, and upstream rate limits were **not** executed at runtime in this documentation pass; verify them using the `curl` commands in [API_EXAMPLES.md](./API_EXAMPLES.md).

---

## 1. Architecture Overview

| Layer | Base URL / Mechanism | Purpose | Source |
| :--- | :--- | :--- | :--- |
| **Next.js API Proxy** | `/api/*` (same-origin) | Proxies music catalog, search, lyrics, and audio downloads | `app/api/**`, `lib/backend-jiosaavn.ts` |
| **Upstream Music API** | `https://saaz-next.vercel.app/api` (configurable via `UPSTREAM_API` / `NEXT_PUBLIC_API_URL`) | Upstream JioSaavn-backed metadata & stream URL provider | `lib/backend-jiosaavn.ts`, `lib/api.ts` |
| **Audio & Image CDNs** | `https://*.saavncdn.com/...` | Direct HTTPS audio streaming (`.mp4`/`.m4a`) and artwork | `lib/api.ts`, `app/api/download/route.ts` |
| **Avatar Service** | `https://api.dicebear.com/7.x/thumbs/svg` | Public SVG avatar generation from user seed | `context/LibraryContext.tsx` |
| **Listen Together Sync** | Supabase Realtime Channels (`chill:{code}`) | Real-time playback state & presence sync across listeners | `lib/supabase.ts`, `context/RoomContext.tsx` |
| **User Profile, Favorites & Playlists** | Client-side `localStorage` (`chill:v1`) + `IndexedDB` (`chill_offline_music_db`) | Local-only persistence (no server-side auth or user DB API) | `context/LibraryContext.tsx`, `lib/offlineStorage.ts` |

---

## 2. Authentication & Session Model

- **Music Catalog & Search APIs (`/api/*`)**: No API key, bearer token, or user session is required by the Next.js proxy routes or client `lib/api.ts` calls.
- **User Accounts / Auth**: There is **no** server-side login, registration, JWT, or OAuth endpoint in this project. User profile (`name`, `seed`), `favorites`, `recently` played, custom `playlists`, and EQ/quality `settings` are stored locally in `localStorage` (`chill:v1`).
- **Listen Together (Supabase Realtime)**: Uses a public Supabase project URL (`NEXT_PUBLIC_SUPABASE_URL`) and public anonymous key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) with `auth: { persistSession: false }`. No user login session is created.

---

## 3. Music Catalog, Search & Streaming Endpoints

All Next.js proxy routes return JSON in the upstream envelope:
```json
{
  "success": true,
  "data": { ... }
}
```
On error, the proxy returns:
```json
{
  "success": false,
  "message": "Error description"
}
```
Status codes: `400` (missing param), `403` (disallowed download host), `500` (upstream/proxy failure), `504` (10s upstream timeout).

### 3.1 Home Modules & Discovery
- **API Name**: Get Home Modules
- **Method**: `GET`
- **Local Proxy URL**: `/api/modules`
- **Upstream URL**: `https://saaz-next.vercel.app/api/modules`
- **Auth**: None
- **Query Parameters**:
  - `lang` (optional, string): Language filter (e.g., `hindi`, `english`)
- **Headers**: `Accept: application/json`
- **Response `data` structure**:
  ```json
  {
    "trending": [ { "id": "...", "name": "...", "type": "song|album|playlist", "image": [...] } ],
    "charts": [ { "id": "...", "name": "...", "type": "playlist", "image": [...] } ],
    "playlists": [ { "id": "...", "name": "...", "type": "playlist", "songCount": 50, "image": [...] } ],
    "albums": [ { "id": "...", "name": "...", "type": "album", "year": "2026", "image": [...] } ]
  }
  ```
- **Used by**: `app/page.tsx` (`api.modules()`), cached in `localStorage` (`chill:cached_modules`) with `DEFAULT_MODULES` fallback.

### 3.2 Global Search
- **API Name**: Global Search
- **Method**: `GET`
- **Local Proxy URL**: `/api/search`
- **Upstream URL**: `https://saaz-next.vercel.app/api/search`
- **Auth**: None
- **Query Parameters**:
  - `q` (required, string): Search query (empty/whitespace returns `{ success: true, data: { results: [] } }` immediately)
- **Response `data` structure**: Object containing `songs`, `artists`, `albums`, `playlists` (either as `{ results: [...] }` or arrays depending on upstream).
- **Used by**: `components/SearchBar.tsx`, `app/search/page.tsx`, `app/page.tsx` (`api.search(q)`).

### 3.3 Search Songs
- **API Name**: Search Songs
- **Method**: `GET`
- **Local Proxy URL**: `/api/search/songs`
- **Upstream URL**: `https://saaz-next.vercel.app/api/search/songs`
- **Auth**: None
- **Query Parameters**:
  - `q` (required, string): Song/artist/keyword query
  - `page` (optional, number, default `1`): Page index
  - `limit` (optional, number, default `40`): Results per page
- **Response `data` structure**: `{ "results": [ Song ] }` (or `Song[]`).
- **Used by**: `components/SearchBar.tsx`, `app/search/page.tsx`, `app/page.tsx`, `app/artist/[id]/page.tsx`.

### 3.4 Search Artists
- **API Name**: Search Artists
- **Method**: `GET`
- **Local Proxy URL**: `/api/search/artists`
- **Upstream URL**: `https://saaz-next.vercel.app/api/search/artists`
- **Auth**: None
- **Query Parameters**: `q` (required), `page` (default `1`), `limit` (default `40`)
- **Response `data` structure**: `{ "results": [ Artist ] }`
- **Used by**: `app/search/page.tsx`, `app/artists/page.tsx`, `components/SongRow.tsx`, `app/album/[id]/page.tsx`.

### 3.5 Search Albums
- **API Name**: Search Albums
- **Method**: `GET`
- **Local Proxy URL**: `/api/search/albums`
- **Upstream URL**: `https://saaz-next.vercel.app/api/search/albums`
- **Auth**: None
- **Query Parameters**: `q` (required), `page` (default `1`), `limit` (default `40`)
- **Response `data` structure**: `{ "results": [ Album ] }`
- **Used by**: `app/search/page.tsx`, `app/albums/page.tsx`.

### 3.6 Search Playlists
- **API Name**: Search Playlists
- **Method**: `GET`
- **Local Proxy URL**: `/api/search/playlists`
- **Upstream URL**: `https://saaz-next.vercel.app/api/search/playlists`
- **Auth**: None
- **Query Parameters**: `q` (required), `page` (default `1`), `limit` (default `40`)
- **Response `data` structure**: `{ "results": [ Playlist ] }`
- **Used by**: `app/search/page.tsx`.

### 3.7 Song Details & Stream URLs
- **API Name**: Get Song Details
- **Method**: `GET`
- **Local Proxy URL**: `/api/song/{id}`
- **Upstream URL**: `https://saaz-next.vercel.app/api/song/{id}`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Song ID
- **Response `data` structure**:
  ```json
  {
    "id": "songId",
    "name": "Track Title",
    "duration": 240,
    "year": "2024",
    "language": "hindi",
    "primaryArtists": "Artist Name",
    "album": { "id": "albumId", "name": "Album Name" },
    "image": [{ "quality": "500x500", "url": "https://..." }],
    "downloadUrl": [
      { "quality": "96kbps", "url": "https://..." },
      { "quality": "160kbps", "url": "https://..." },
      { "quality": "320kbps", "url": "https://..." }
    ],
    "hasLyrics": true
  }
  ```
- **Used by**: `context/PlayerContext.tsx` (`api.song(id)` for missing stream URLs and mid-playback stream recovery).

### 3.8 Album Details
- **API Name**: Get Album Details
- **Method**: `GET`
- **Local Proxy URL**: `/api/album/{id}`
- **Upstream URL**: `https://saaz-next.vercel.app/api/album/{id}`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Album ID
- **Response `data` structure**: `Album` object with `songs: Song[]`.
- **Used by**: `app/album/[id]/page.tsx` (`api.album(id)`).

### 3.9 Playlist Details
- **API Name**: Get Playlist Details
- **Method**: `GET`
- **Local Proxy URL**: `/api/playlist/{id}`
- **Upstream URL**: `https://saaz-next.vercel.app/api/playlist/{id}`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Public Playlist ID
- **Response `data` structure**: `Playlist` object with `songs: Song[]`.
- **Used by**: `app/playlist/[id]/page.tsx` (`api.playlist(id)`).

### 3.10 Artist Details
- **API Name**: Get Artist Details
- **Method**: `GET`
- **Local Proxy URL**: `/api/artist/{id}`
- **Upstream URL**: `https://saaz-next.vercel.app/api/artist/{id}`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Artist ID
- **Response `data` structure**: `Artist` object with `name`, `bio`, `followerCount`, `image`, `topSongs: Song[]`, `topAlbums: Album[]`.
- **Used by**: `app/artist/[id]/page.tsx` (`api.artist(id)`).

### 3.11 Artist Songs (Paginated)
- **API Name**: Get Artist Songs
- **Method**: `GET`
- **Local Proxy URL**: `/api/artist/{id}/songs`
- **Upstream URL**: `https://saaz-next.vercel.app/api/artist/{id}/songs`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Artist ID
- **Query Parameters**:
  - `page` (optional, default `1`)
  - `sortBy` (optional, default `popularity`)
  - `sortOrder` (optional, default `desc`)
- **Used by**: `app/artist/[id]/page.tsx` (`api.artistSongs(...)`).

### 3.12 Artist Albums (Paginated)
- **API Name**: Get Artist Albums
- **Method**: `GET`
- **Local Proxy URL**: `/api/artist/{id}/albums`
- **Upstream URL**: `https://saaz-next.vercel.app/api/artist/{id}/albums`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Artist ID
- **Query Parameters**: `page` (optional, default `1`)
- **Used by**: `app/artist/[id]/page.tsx` (`api.artistAlbums(...)`).

### 3.13 Song Lyrics
- **API Name**: Get Lyrics
- **Method**: `GET`
- **Local Proxy URL**: `/api/lyrics/{id}`
- **Upstream URL**: `https://saaz-next.vercel.app/api/lyrics/{id}`
- **Auth**: None
- **Path Parameters**: `id` (required, string): Song ID
- **Used by**: `components/LyricsModal.tsx` (`api.lyrics(id)`).

### 3.14 Audio Download Proxy
- **API Name**: Download Audio File
- **Method**: `GET`
- **Local Proxy URL**: `/api/download`
- **Auth**: None
- **Query Parameters**:
  - `url` (required, string): Direct CDN audio URL. **Must** belong to `*.saavncdn.com` or `*.jiosaavn.com` (otherwise returns `403`).
  - `name` (optional, string, default `song.m4a`): Suggested download filename.
- **Response**: Binary audio stream (`Content-Type: audio/mp4` or upstream type, `Content-Disposition: attachment`, `Access-Control-Allow-Origin: *`).
- **Used by**: `context/DownloadContext.tsx` (fallback when direct CORS fetch to CDN fails).

---

## 4. External Services & Non-REST Integrations

### 4.1 Direct Audio Streaming (`downloadUrl[]`)
- Audio files are streamed directly from URLs in `song.downloadUrl` (e.g., `https://aac.saavncdn.com/...`) using the HTML5 `<audio>` element (`context/PlayerContext.tsx`).
- Supports `12kbps`, `48kbps`, `96kbps`, `160kbps`, `320kbps` quality selection (`getAudioUrl(song, quality)`).

### 4.2 DiceBear Avatar API
- **URL**: `https://api.dicebear.com/7.x/thumbs/svg?seed={seed}`
- **Method**: `GET`
- **Auth**: None
- **Used by**: `context/LibraryContext.tsx` (`getAvatarUrl(seed)`), rendered in `components/Header.tsx` and `components/OnboardingModal.tsx`.

### 4.3 Supabase Realtime (Listen Together)
- **Transport**: WebSocket (Supabase Realtime Broadcast + Presence)
- **Channel Format**: `chill:{ROOM_CODE}` or `chill:{ROOM_CODE}:{HASHED_PASSWORD}`
- **Events**:
  - Broadcast `state`: `{ song, position, isPlaying, at }`
  - Broadcast `sync-request`: `{}`
  - Presence `sync`: `{ key, name, seed, id, roomName }`
- **Used by**: `lib/supabase.ts`, `context/RoomContext.tsx`.

### 4.4 Local-Only Features (No Backend API)
- **Favorites**: `localStorage` (`chill:v1` -> `favorites`)
- **Recently Played**: `localStorage` (`chill:v1` -> `recently`)
- **Custom Playlists**: `localStorage` (`chill:v1` -> `playlists`)
- **User Profile & Settings**: `localStorage` (`chill:v1` -> `profile`, `settings`)
- **Offline Audio Downloads & Cached Entities**: IndexedDB (`chill_offline_music_db`)

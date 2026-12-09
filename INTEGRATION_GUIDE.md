# Developer Integration Guide

This guide explains how another developer (web, React Native, Flutter, or Android/iOS) can integrate with the same music APIs used by Chill Music.

---

## 1. Choosing the Base URL
- **Option A — Use your own Next.js proxy (`/api/*`)**:
  - Recommended for web apps to avoid browser CORS issues and keep `UPSTREAM_API` configurable on the server.
  - Includes `/api/download` for proxying `.m4a`/`.mp4` audio downloads with `Access-Control-Allow-Origin: *`.
- **Option B — Call the upstream API directly**:
  - Base URL: `https://saaz-next.vercel.app/api`
  - Works directly from server-side code, cURL, or native mobile clients (Android/iOS) without browser CORS restrictions.
  - Note: Rate limits and uptime depend on the upstream host (`saaz-next.vercel.app`).

---

## 2. Environment Variables
Set these in `.env.local` (never commit secrets):

| Variable | Scope | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `UPSTREAM_API` | Server-only | No | Overrides upstream API base URL (default: `https://saaz-next.vercel.app/api`) |
| `NEXT_PUBLIC_API_URL` | Public | No | Overrides client API base URL for non-localhost builds |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | No | Your Supabase project URL for Listen Together rooms |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | No | Your Supabase anonymous public key for Realtime |

---

## 3. Streaming & Playback Flow
1. Search or browse (`/api/modules`, `/api/search/songs`, `/api/artist/{id}/songs`, `/api/album/{id}`, `/api/playlist/{id}`).
2. Check `song.downloadUrl` (array of `{ quality, url }`).
   - Qualities: `12kbps`, `48kbps`, `96kbps`, `160kbps`, `320kbps`.
   - If `downloadUrl` is missing on a search result, call `GET /api/song/{id}` to fetch the full `Song` object.
3. Pass the selected HTTPS `url` to your audio player (HTML5 `<audio>`, ExoPlayer/Media3 on Android, AVPlayer on iOS).
   - **CORS note for web**: Do not set `crossOrigin="anonymous"` on `<audio>` unless you are routing through Web Audio API nodes, as some CDN range responses may not include CORS headers.
4. For offline downloads on web, fetch the audio URL (falling back to `/api/download?url=...`) and store the `Blob` + `Song` metadata in IndexedDB.

---

## 4. Handling Response Shape Variations
Upstream responses can return lists either directly (`[...]`), under `data.results`, or under `data.{type}.results` (for `/search`). Normalize responses before rendering and decode HTML entities (`&amp;`, `&quot;`, `&#039;`) in track/artist/album names.

---

## 5. User Data, Favorites & Playlists
This project does **not** have a backend user/auth API. If your friend needs multi-device account sync, they will need to add their own backend/database (e.g., Supabase Auth + Postgres tables) rather than relying on `localStorage`.

---

## 6. Availability & Restrictions Summary
- **Publicly callable without user session**: All `/api/*` catalog, search, artist, album, playlist, lyrics, and download proxy routes.
- **CORS**: Browser requests to third-party domains may be blocked unless routed through your Next.js `/api/*` proxy or a native mobile HTTP client.
- **Live Verification**: Endpoint availability, response latency, and upstream rate limits were not tested at runtime in this documentation pass; run the `curl` examples in [API_EXAMPLES.md](./API_EXAMPLES.md) before production use.

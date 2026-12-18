const CACHE_VERSION = "v2";
const STATIC_CACHE = `chill-static-${CACHE_VERSION}`;
const PAGES_CACHE = `chill-pages-${CACHE_VERSION}`;
const API_CACHE = `chill-api-${CACHE_VERSION}`;

const APP_SHELL_URLS = [
  "/",
  "/search",
  "/youtube",
  "/downloads",
  "/favorites",
  "/playlists",
  "/albums",
  "/artists",
  "/settings",
  "/manifest.webmanifest",
  "/manifest.json",
  "/icon-192x192.png",
  "/icon-512x512.png",
  "/icon-maskable-192x192.png",
  "/icon-maskable-512x512.png",
  "/icon.png",
  "/apple-icon.png",
  "/logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const validCaches = new Set([STATIC_CACHE, PAGES_CACHE, API_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !validCaches.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isPrivateOrNonCacheable(request, url) {
  if (request.method !== "GET") return true;
  if (request.headers.has("Authorization")) return true;
  if (url.pathname.startsWith("/api/auth")) return true;
  if (url.pathname.startsWith("/api/download")) return true;
  if (request.destination === "audio" || request.destination === "video") return true;
  if (/\.(mp3|mp4|m4a|aac|ogg|wav|flac)(\?|$)/i.test(url.pathname)) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/icons/") ||
      /\.(png|jpg|jpeg|webp|svg|ico|woff2?|css|js)$/i.test(url.pathname) ||
      url.pathname === "/manifest.json" ||
      url.pathname === "/manifest.webmanifest")
  );
}

function isPublicMetadataApi(url) {
  return (
    url.pathname.startsWith("/api/modules") ||
    url.pathname.startsWith("/api/artist") ||
    url.pathname.startsWith("/api/album") ||
    url.pathname.startsWith("/api/playlist") ||
    url.pathname.startsWith("/api/song") ||
    url.pathname.startsWith("/api/lyrics") ||
    (url.hostname === "saaz-next.vercel.app" && url.pathname.startsWith("/api/"))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (isPrivateOrNonCacheable(request, url)) {
    return;
  }

  // 1. Navigation requests: Network First with cached page / app-shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          if (cachedPage) return cachedPage;
          const cachedShell = await caches.match("/");
          if (cachedShell) return cachedShell;
          return new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
    return;
  }

  // 2. Static assets & Next.js chunks: Cache First with network fallback
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // 3. Public Music Metadata API: Network First with cached fallback
  if (isPublicMetadataApi(url)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ success: false, message: "Offline: cached data unavailable" }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        })
    );
  }
});

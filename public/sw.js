/* Madrasaty Safe Production Service Worker
 * - Precaches minimal offline shell + brand icons only.
 * - Strictly bypasses all POST/mutations, Server Actions, /api/*, /auth/*, OAuth, and authenticated portals.
 */
const STATIC_CACHE = "madrasaty-static-v1";
const PRECACHE_URLS = [
  "/offline",
  "/images/madrasaty-mark.webp",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isBypassPath(pathname) {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/super-admin") ||
    pathname.startsWith("/settings")
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Never intercept non-GET requests or Next.js Server Actions
  if (req.method !== "GET" || req.headers.has("next-action")) {
    return;
  }

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || isBypassPath(url.pathname)) {
    return;
  }

  // Immutable static assets: Cache-first with background fill
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        });
      })
    );
    return;
  }

  // Document navigations: Network-first with crisp Arabic /offline fallback when offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        const offline = await caches.match("/offline");
        return offline || Response.error();
      })
    );
  }
});

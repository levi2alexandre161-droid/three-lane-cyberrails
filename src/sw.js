// Vite injects the complete client bundle and a version for atomic updates.
const cacheName = "cyber-rails-" + __VERSION__;
const files = new Set(__FILES__);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          [...files, "/"].map(
            (path) => new Request(path, { cache: "reload", credentials: "omit" }),
          ),
        ),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("cyber-rails-") && key !== cacheName) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (
    request.mode === "navigate" &&
    ["/", "/loja", "/ranking", "/codigos", "/auth", "/admin"].includes(url.pathname)
  ) {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match("/")));
  } else if (files.has(url.pathname)) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(url.pathname)) || fetch(request)),
    );
  }
});

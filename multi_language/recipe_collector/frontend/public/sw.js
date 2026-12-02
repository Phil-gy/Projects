const CACHE = "rabeas-ui-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(["/shopping-list", "/groceries/basket.svg"])));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("rabeas-ui-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => {
  if (event.data?.type !== "PRECACHE_UI" || !Array.isArray(event.data.urls)) return;
  const urls = event.data.urls.slice(0, 100).filter((value) => {
    try { const url = new URL(value); return url.origin === self.location.origin && url.pathname.startsWith("/_next/static/"); }
    catch { return false; }
  });
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(urls.map((url) => cache.add(url)))));
});
self.addEventListener("fetch", (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || ["/login", "/settings"].includes(url.pathname)) return;
  const asset = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/groceries/");
  if (!asset && request.mode !== "navigate") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (asset) { const cached = await cache.match(request); if (cached) return cached; }
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    } catch {
      return await cache.match(request) || (!asset && await cache.match("/shopping-list")) || Response.error();
    }
  })());
});

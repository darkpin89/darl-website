// DARL Fighter service worker: makes the game installable and playable offline (VS CPU).
// Network first for the game page (so updates arrive immediately), cache fallback when offline.
const CACHE = "darl-fighter-v1";
const SHELL = ["/fighter", "/fighter/manifest.webmanifest", "/fighter/icon-192.png", "/fighter/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("darl-fighter-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith("/fighter")) return;
  const isPage = req.mode === "navigate";
  const key = isPage ? "/fighter" : req;
  if (url.pathname.startsWith("/fighter/music/")) {
    // songs: cache first (large, rarely change)
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.status === 200) { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(req, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(req).then(r => { if (r.status === 200) { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(key, c)); } return r; })
    .catch(() => caches.match(key).then(hit => hit || caches.match("/fighter"))));
});

// WOL: simpan game dalam peranti supaya app yang dipasang boleh dibuka tanpa internet.
// Internet dulu (versi baru terus masuk), simpanan hanya bila tiada internet. Link berkunci tidak disimpan.
const C = "wol-1", ASAS = ["index.html", "poster.jpg", "logo.webp", "icon-192.png", "icon-180.png"].map(f => "/langkahsuka/" + f);
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(ASAS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), nav = e.request.mode === "navigate";
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const k = nav ? ASAS[0] : u.pathname;
  if (!nav && !ASAS.includes(k) && k !== "/langkahsuka/game.bin") return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.status === 200 && k !== "/langkahsuka/game.bin") { const s = r.clone(); caches.open(C).then(c => c.put(k, s)); }
    return r;
  }).catch(async x => (await caches.match(k)) || Promise.reject(x)));
});

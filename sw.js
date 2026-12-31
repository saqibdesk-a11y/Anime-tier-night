/* Lightweight Service Worker: instant static assets + fresh network-first HTML so deploys show up immediately.
   Never caches /api/* requests so live multiplayer polling always stays real-time. */
const CACHE = "agn-v3.6.0";
const SHELL = [
  "/festival.css", "/manga.css", "/i18n.js", "/theme.js", "/juice.js",
  "/avatars.js", "/backguard.js", "/chat.js", "/pranks.js",
  "/roombar.js", "/howto.js", "/animefilter.js", "/account.js", "/flags.js",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Images, icons, sounds: Stale-While-Revalidate (0ms cache hit + fresh background update)
  const isMedia = /\.(jpg|webp|png|mp3|ogg|wav|webmanifest)$/.test(url.pathname);
  if (isMedia) {
    e.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req).then(cached => {
          const fresh = fetch(req).then(res => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          }).catch(() => cached);
          return cached || fresh;
        })
      )
    );
    return;
  }

  // HTML, JS, CSS: Network-first so silent hotfixes & deploys take effect immediately without stuck caches
  if (req.mode === "navigate" || /\.(js|css)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok && !url.searchParams.has("room")) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
  }
});

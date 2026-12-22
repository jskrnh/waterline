/* Waterline service worker — shell caching only.
   Network-first so a deploy is picked up immediately;
   the cache is a fallback for offline use. */
const CACHE = "waterline-v44";
const SHELL = ["/", "/index.html", "/app.js", "/account.js", "/vendor/supabase-js-2.118.0.js", "/icon.svg", "/icon-192.png", "/manifest.webmanifest", "/fonts/inter-latin.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith("waterline-lite-")).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  // never cache API traffic (Supabase auth and data must always be live)
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // config.js must always come from the network so a key change takes effect at once
  if (url.pathname.endsWith("/config.js")) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && !url.search) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }   // never store sign-in links or error pages
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match("/index.html")))
  );
});

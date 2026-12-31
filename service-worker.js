const CACHE = "punkter-v0.8.1";
const CORE = [
  "./", "./index.html", "./manifest.json", "./css/app.css",
  "./js/app.js", "./js/db.js", "./js/calculator.js", "./js/grading.js",
  "./js/table.js", "./js/list-data.js", "./js/backup.js",
  "./assets/icons/icon.svg", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  const pathname = new URL(req.url).pathname;
  if (pathname.startsWith("/api/") || pathname.startsWith("/.netlify/identity/") || pathname.startsWith("/.netlify/functions/")) return;
  event.respondWith(caches.match(req).then(cached => cached || fetch(req).then(response => {
    const copy = response.clone();
    caches.open(CACHE).then(cache => cache.put(req, copy));
    return response;
  }).catch(() => caches.match("./index.html"))));
});

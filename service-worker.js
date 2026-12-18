// Made by scripts/write-service-worker.js. Do not edit.
const VERSION = "a2bbcbd0"
const CACHE = 'swiftgard-' + VERSION
const FILES = [
 "/",
 "/s/",
 "/manifest.json",
 "/favicon.ico",
 "/favicon.svg",
 "/favicon-96x96.png",
 "/logo192.png",
 "/logo512.png",
 "/apple-touch-icon.png",
 "/static/css/main.f2e69183.css",
 "/static/js/main.a2bbcbd0.js",
 "/static/js/551.f2083c3e.chunk.js",
 "/static/js/453.6528624e.chunk.js",
 "/index.html"
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })))),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('swiftgard-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// The page asks for this when the player chooses to reload into a new build.
self.addEventListener('message', event => {
  if (event.data === 'use-new-version') self.skipWaiting()
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    // Pages: this build's copy first, so the site opens with no signal.
    const page = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/'
    event.respondWith(
      caches
        .open(CACHE)
        .then(cache => cache.match(page).then(found => found || cache.match('/')))
        .then(found => found || fetch(request)),
    )
    return
  }
  event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname).then(found => found || fetch(request))))
})

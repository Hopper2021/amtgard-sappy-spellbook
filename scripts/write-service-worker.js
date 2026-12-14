// Writes build/service-worker.js after `react-scripts build`, so the website
// works offline (src/offlineSite.ts registers it, on https only and never in
// the Android app). The worker keeps a copy of this build's files and serves
// the site from it, so it opens with no signal. Each build writes a worker
// with a different version, which is how a browser notices a new build: it
// fetches the new files in the background and the site offers a reload.
const fs = require('fs')
const path = require('path')

const build = path.join(__dirname, '..', 'build')
const manifest = JSON.parse(fs.readFileSync(path.join(build, 'asset-manifest.json'), 'utf8'))
const built = Object.values(manifest.files).filter(file => !/\.(map|txt)$/.test(file))
const kept = ['/', '/s/', '/manifest.json', '/favicon.ico', '/favicon.svg', '/favicon-96x96.png', '/logo192.png', '/logo512.png', '/apple-touch-icon.png']
const files = [...new Set([...kept, ...built])]
const version = path.basename(manifest.files['main.js']).split('.')[1]

const worker = `// Made by scripts/write-service-worker.js. Do not edit.
const VERSION = ${JSON.stringify(version)}
const CACHE = 'swiftgard-' + VERSION
const FILES = ${JSON.stringify(files, null, 1)}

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
`
fs.writeFileSync(path.join(build, 'service-worker.js'), worker)
console.log(`service-worker.js: version ${version}, ${files.length} files`)

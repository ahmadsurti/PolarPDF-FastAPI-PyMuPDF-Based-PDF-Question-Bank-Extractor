// Offline cache: network-first for everything same-origin (so deploys show up immediately),
// falling back to whatever was last fetched. The /api/ extractor is never cached.
const CACHE = 'polarpdf-v2'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
)
self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(request.mode === 'navigate' ? '/' : request, copy)) }
        return res
      })
      .catch(() => caches.match(request.mode === 'navigate' ? '/' : request).then((hit) => hit ?? Response.error())),
  )
})

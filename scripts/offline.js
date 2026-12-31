// Only prebuilt IDE resources are cached. User files never enter this worker.
const prefix = 'nexus-shell-' + self.registration.scope
const version = prefix + build
const names = new Set(assets.map((p) => new URL(p, self.location).href))
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell))),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== version) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url =
    request.url === self.registration.scope ? new URL('./index.html', self.location).href : request.url
  if (names.has(url))
    event.respondWith(
      caches.open(version).then(async (cache) => {
        const hit = await cache.match(url)
        if (hit) return hit
        const response = await fetch(request)
        if (response.ok && response.status === 200)
          await cache.put(url, response.clone()).catch(() => {})
        return response
      }),
    )
})

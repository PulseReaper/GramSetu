const BUILD_ID = '__GRAMSETU_BUILD_ID__'
const BUILD_ASSETS = __GRAMSETU_BUILD_ASSETS__
const SHELL_CACHE = `gramsetu-shell-${BUILD_ID}`
const RUNTIME_CACHE = `gramsetu-runtime-${BUILD_ID}`
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png', ...BUILD_ASSETS]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => ![SHELL_CACHE, RUNTIME_CACHE].includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(SHELL_CACHE)
            await cache.put('/index.html', response.clone())
          }
          return response
        })
        .catch(() => caches.match('/index.html').then((response) => response || Response.error())),
    )
    return
  }

  const cacheableAsset = (url.pathname.startsWith('/assets/') && ['script', 'style', 'font', 'image'].includes(request.destination))
    || url.pathname.startsWith('/icons/')
    || url.pathname === '/manifest.webmanifest'
  if (!cacheableAsset) return

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached
      return fetch(request).then(async (response) => {
        // Cache only complete same-origin static responses, never API or user-data requests.
        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(RUNTIME_CACHE)
          await cache.put(request, response.clone())
        }
        return response
      })
    }),
  )
})

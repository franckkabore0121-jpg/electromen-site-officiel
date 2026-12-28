// Dedicated Service Worker for /gestion (ELECTRO-MEN Gestion PWA)
const CACHE_NAME = 'electromen-gestion-v1'
const GESTION_SCOPE = '/gestion'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        '/gestion',
        '/gestion-manifest.json',
        '/pwa-192x192.png',
        '/pwa-512x512.png',
      ]).catch(() => undefined),
    ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('electromen-gestion-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Never cache API calls, auth requests, or external Supabase mutations.
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/gestion-sw.js'
  ) {
    return
  }

  // Network-first strategy for /gestion HTML navigation so updates land immediately.
  if (request.mode === 'navigate' && url.pathname.startsWith(GESTION_SCOPE)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone()
          void caches.open(CACHE_NAME).then((cache) => cache.put('/gestion', clone))
          return response
        })
        .catch(() => caches.match('/gestion').then((cached) => cached || caches.match('/index.html'))),
    )
    return
  }

  // Stale-while-revalidate for static assets requested from /gestion.
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.json')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone()
              void caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
            }
            return response
          })
          .catch(() => cached)
        return cached || fetched
      }),
    )
  }
})

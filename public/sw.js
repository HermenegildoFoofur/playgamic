// Service worker de Playgamic: app shell offline y carga rápida.
// No toca otras origins (remoteStorage, OSM, BGG) ni peticiones que no sean GET.
const VERSION = 'playgamic-v13'
const BASE = new URL('./', self.registration.scope).pathname // '/playgamic/' o '/'
const SHELL = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest',
  BASE + 'icono-192.png',
  BASE + 'icono-512.png',
  BASE + 'apple-touch-icon.png',
  BASE + 'notificacion.png',
  BASE + 'favicon.svg',
]

async function precache() {
  const cache = await caches.open(VERSION)
  await Promise.allSettled(SHELL.map((u) => cache.add(u)))
  // Los assets de Vite llevan hash: se sacan del index y se guardan para offline.
  try {
    const res = await fetch(BASE + 'index.html', { cache: 'no-store' })
    if (res.ok) {
      await cache.put(BASE + 'index.html', res.clone())
      const html = await res.text()
      const urls = new Set()
      for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const v = m[1]
        if (v.startsWith(BASE + 'assets/')) urls.add(v)
      }
      await Promise.allSettled([...urls].map((u) => cache.add(u)))
    }
  } catch (e) { /* sin red: se queda lo que haya */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('playgamic-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(BASE)) return

  if (url.pathname === BASE + 'carga-orbita-v2.svg') {
    // El SVG de carga se edita a mano con frecuencia: siempre se pide a la red
    // y, si no hay conexión, se devuelve la última copia guardada.
    event.respondWith((async () => {
      const cache = await caches.open(VERSION)
      try {
        const res = await fetch(req)
        if (res && res.ok) { cache.put(req, res.clone()); return res }
        return res
      } catch (e) {
        const cached = await cache.match(req)
        return cached || Response.error()
      }
    })())
    return
  }

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req)
        if (res && res.ok) {
          const cache = await caches.open(VERSION)
          cache.put(BASE + 'index.html', res.clone())
          return res
        }
        return res
      } catch (e) {
        const cache = await caches.open(VERSION)
        const cached = (await cache.match(BASE + 'index.html')) || (await cache.match(BASE))
        if (cached) return cached
        return Response.error()
      }
    })())
    return
  }

  event.respondWith((async () => {
    const cache = await caches.open(VERSION)
    const cached = await cache.match(req)
    if (cached) return cached
    try {
      const res = await fetch(req)
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone())
      return res
    } catch (e) {
      return cached || Response.error()
    }
  })())
})


// Clic en una notificación: lleva a la conversación o al chat de la partida.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const ruta = String(data.ruta || '/').replace(/^\/+/, '')
  const cuenta = String(data.cuenta || '').toLowerCase()
  const destino = new URL(BASE + ruta, self.location.origin)
  if (cuenta) destino.searchParams.set('cuenta', cuenta)
  const url = destino.href
  event.waitUntil((async () => {
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of clientes) {
      if (c.url.startsWith(self.location.origin + BASE)) {
        try {
          c.postMessage({ tipo: 'playgamic:ir', ruta: '/' + ruta, cuenta })
          if ('focus' in c) await c.focus()
          return
        } catch (e) { /* siguiente cliente */ }
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url)
  })())
})

// Generado por scripts/generar-sw.mjs — NO editar a mano.
const VERSION = "c64f4fd25ed6"
const NOMBRE_CACHE = 'pharmastock-cache-' + VERSION
const ARCHIVOS_PRECACHE = [
  "assets/exceljs.min-BP9awS_S.js",
  "assets/html2canvas-HllX4o4C.js",
  "assets/index-DwpgceFM.js",
  "assets/index-grRc7vs5.css",
  "assets/index.es-ClfkBp-x.js",
  "assets/purify.es-DuRL7t6i.js",
  "favicon.svg",
  "index.html",
  "manifest.webmanifest"
]
// Base real de esta instancia (ej. "https://x.github.io/pharmastock-web/")
// — nunca hardcodeada, se resuelve sola contra donde sea que este sw.js
// termine sirviéndose.
const BASE = self.registration.scope
const URL_INDEX = new URL('index.html', BASE).toString()

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(NOMBRE_CACHE)
      // Uno por uno (no cache.addAll): si UN archivo falla (404 puntual,
      // corte de red a mitad de la descarga), el resto igual queda
      // precacheado en vez de perder todo el precache por un solo fallo.
      await Promise.all(
        ARCHIVOS_PRECACHE.map(async (ruta) => {
          const url = new URL(ruta, BASE).toString()
          try {
            const respuesta = await fetch(url, { cache: 'reload' })
            if (respuesta.ok) await cache.put(url, respuesta)
          } catch {
            // Sin red en el momento de instalar el SW — se reintenta solo
            // en la próxima instalación (próximo deploy/visita con red).
          }
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys()
      await Promise.all(
        nombres
          .filter((nombre) => nombre.startsWith('pharmastock-cache-') && nombre !== NOMBRE_CACHE)
          .map((nombre) => caches.delete(nombre)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (new URL(request.url).origin !== self.location.origin) return // Supabase/API: nunca interceptar

  // HashRouter: cualquier navegación real es SIEMPRE index.html (el ruteo
  // pasa por el fragmento #, nunca llega al servidor) — cache-first con
  // fallback a red para no romper si todavía no se precacheó.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(NOMBRE_CACHE)
        const enCache = await cache.match(URL_INDEX)
        if (enCache) return enCache
        try {
          return await fetch(request)
        } catch {
          return (await cache.match(URL_INDEX)) ?? Response.error()
        }
      })(),
    )
    return
  }

  // Resto de assets propios: cache-first (rápido + funciona sin red),
  // actualizando la cache en segundo plano si hay red (stale-while-revalidate).
  event.respondWith(
    (async () => {
      const cache = await caches.open(NOMBRE_CACHE)
      const enCache = await cache.match(request)
      const actualizar = fetch(request)
        .then((respuesta) => {
          if (respuesta.ok) cache.put(request, respuesta.clone())
          return respuesta
        })
        .catch(() => null)
      return enCache ?? (await actualizar) ?? Response.error()
    })(),
  )
})

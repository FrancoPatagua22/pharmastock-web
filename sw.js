// Generado por scripts/generar-sw.mjs — NO editar a mano.
const VERSION = "4cd5eda5aac1"
const NOMBRE_CACHE = 'pharmastock-cache-' + VERSION
const ARCHIVOS_PRECACHE = [
  "assets/exceljs.min-BVgHSfOo.js",
  "assets/html2canvas-BbcmaaPd.js",
  "assets/index-CLMcFw5-.css",
  "assets/index-eeKKlTm8.js",
  "assets/index.es-Za1L_djX.js",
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

/**
 * Bug real (hallado en producción): con el `navigate` cache-first de antes,
 * una pestaña abierta antes de un deploy quedaba sirviendo el `index.html`
 * VIEJO para siempre — ni un F5 lo notaba, porque el handler devolvía la
 * cache sin siquiera consultar la red si ya había algo cacheado. Un hospital
 * con esta app bajo desarrollo activo (deploys frecuentes) necesita que la
 * PRÓXIMA carga ya tenga el fix, no "la de después de activarse el nuevo SW
 * (que a su vez puede tardar otra recarga más)". Con tiempo límite para no
 * perder el objetivo real de este Service Worker (LAN sin internet real).
 */
function fetchConTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const vencido = setTimeout(() => reject(new Error('timeout')), ms)
    fetch(request, { cache: 'no-store' }).then(
      (respuesta) => {
        clearTimeout(vencido)
        resolve(respuesta)
      },
      (err) => {
        clearTimeout(vencido)
        reject(err)
      },
    )
  })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (new URL(request.url).origin !== self.location.origin) return // Supabase/API: nunca interceptar

  // HashRouter: cualquier navegación real es SIEMPRE index.html (el ruteo
  // pasa por el fragmento #, nunca llega al servidor) — network-first (con
  // timeout corto) para que la PRÓXIMA carga ya traiga el último deploy sin
  // depender de que el SW nuevo haya terminado de activarse. Los archivos
  // (JS/CSS con nombre hasheado) que ese `index.html` fresco referencia y
  // todavía no estén precacheados se resuelven solos por el fetch-fallback
  // del handler de assets de abajo. Sin red (o LAN lenta que supera el
  // timeout): cae a la última copia cacheada, que sigue siendo el objetivo
  // real de este Service Worker.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(NOMBRE_CACHE)
        try {
          const respuesta = await fetchConTimeout(request, 2500)
          if (respuesta.ok) await cache.put(URL_INDEX, respuesta.clone())
          return respuesta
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

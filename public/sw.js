// Guarda la app y las últimas respuestas para poder consultarla sin conexión. Los cambios siempre van a la red.
const APP = 'voyen-app-1',
  DATA = 'voyen-data-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => ![APP, DATA].includes(n)).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('message', e => {
  if (e.origin !== self.location.origin || e.data !== 'clear') return
  turn++
  e.waitUntil(caches.delete(DATA).then(() => e.ports[0]?.postMessage('ok')))
})
// Sube al cambiar de perfil: lo que se pidió antes ya no se guarda.
let turn = 0
const put = async (name, req, res, asked = turn) => {
  if (res.ok && (name !== DATA || asked === turn)) {
    const c = await caches.open(name)
    await c.put(req, res.clone())
    if (name === DATA) {
      const k = await c.keys()
      for (const old of k.slice(0, k.length - 400)) await c.delete(old)
    }
  }
  return res
}
self.addEventListener('fetch', e => {
  const asked = turn
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (u.pathname.startsWith('/assets/') || /^\/api\/(covers|backdrops)\//.test(u.pathname))
    return e.respondWith(
      caches
        .match(e.request)
        .then(
          r =>
            r || fetch(e.request).then(x => put(u.pathname.startsWith('/assets/') ? APP : DATA, e.request, x, asked)),
        ),
    )
  // Un enlace o una página pública trae su propio título y no debe quedar guardado como si fuera la app.
  if (/^\/[cu]\//.test(u.pathname)) return
  if (e.request.mode === 'navigate')
    return e.respondWith(
      fetch(e.request)
        .then(x => put(APP, '/', x))
        .catch(() => caches.match('/')),
    )
  if (/^\/api\/(home|library|works|history|stats|me|facets|state|lists|suggestions|profiles)/.test(u.pathname))
    e.respondWith(
      fetch(e.request)
        .then(x => put(DATA, e.request, x, asked))
        .catch(async err => (await caches.match(e.request)) ?? Promise.reject(err)),
    )
})

import { getCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import * as auth from '../core/auth.ts'
import { hosted } from '../core/net.ts'
import { AppError } from '../core/errors.ts'
import { COOKIE, type Kit, type App } from './http.ts'

/** Cabeceras, tamaños y origen: vale para todas las rutas. */
export function guard(app: App) {
  app.use(async (c, next) => {
    await next()
    c.header('x-content-type-options', 'nosniff')
    c.header('referrer-policy', 'same-origin')
    c.header('x-frame-options', 'DENY')
    c.header(
      'content-security-policy',
      "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
  })
  // Se lee entero en memoria: donde hay cuentas ajenas, una sola no debe poder agotarla.
  const mb = hosted() ? 50 : 200
  const big = bodyLimit({
    maxSize: mb * 2 ** 20,
    onError: () => {
      throw new AppError(422, `El archivo pasa de ${mb} MB`)
    },
  })
  const small = bodyLimit({
    maxSize: 2 ** 20,
    onError: () => {
      throw new AppError(422, 'Datos demasiado grandes')
    },
  })
  // Una lista recibida trae hasta mil obras con su resumen.
  const list = bodyLimit({
    maxSize: 8 * 2 ** 20,
    onError: () => {
      throw new AppError(422, 'Datos demasiado grandes')
    },
  })
  app.use('/api/*', (c, next) =>
    (/^\/api\/(import|restore)/.test(c.req.path)
      ? big
      : /^\/api\/(receive|listenbrainz)/.test(c.req.path)
        ? list
        : small)(c, next),
  )
  app.use('/api/*', async (c, next) => {
    if (!/^\/api\/(covers|backdrops|albums)\//.test(c.req.path)) c.header('cache-control', 'no-store')
    // Protección CSRF: con cookie, un cambio solo se acepta desde el mismo sitio.
    if (
      !['GET', 'HEAD'].includes(c.req.method) &&
      !c.req.header('authorization') &&
      !c.req.path.startsWith('/api/hooks/')
    ) {
      const site = c.req.header('sec-fetch-site'),
        origin = c.req.header('origin')
      if (site ? !['same-origin', 'none'].includes(site) : origin && new URL(origin).host !== c.req.header('host'))
        throw new AppError(403, 'Origen no permitido')
    }
    await next()
  })
}

/** Desde aquí hace falta una sesión o un token. */
export function requireUser(app: App, { db }: Kit) {
  app.use('/api/*', async (c, next) => {
    const bearer = /^Bearer (.+)$/i.exec(c.req.header('authorization') ?? '')?.[1],
      cookie = getCookie(c, COOKIE)
    const uid = bearer ? auth.userByToken(db, bearer) : cookie ? auth.sessionOf(db, cookie)?.user : undefined
    if (!uid) throw new AppError(401, 'Inicia sesión')
    // Otra pestaña pudo cambiar de perfil: sin esto, lo que se anote aquí caería en el diario de otra persona.
    const seen = c.req.header('x-voyen-profile')
    if (!bearer && seen && +seen !== uid) {
      c.header('x-voyen-profile', String(uid))
      throw new AppError(409, 'Cambió el perfil en este equipo')
    }
    c.set('user', uid)
    c.set('role', db.get('select role from users where id=?', uid)!.role)
    c.set('via', bearer ? 'token' : 'session')
    await next()
  })
}

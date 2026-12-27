import { Hono, type Context } from 'hono'
import { setCookie } from 'hono/cookie'
import { compress } from 'hono/compress'
import type { DB } from './core/db.ts'
import { bulkRoutes } from './routes/bulk.ts'
import { linkRoutes, musicRoutes, scrobbleRoutes } from './routes/music.ts'
import { AppError } from './core/errors.ts'
import { COOKIE, type Env, type Kit } from './routes/http.ts'
import { profileRoutes, pickerRoutes } from './routes/profiles.ts'
import { publicRoutes, socialRoutes } from './routes/social.ts'
import { sessionRoutes } from './routes/session.ts'
import { hookRoutes } from './routes/hooks.ts'
import { accountRoutes } from './routes/account.ts'
import { serverRoutes } from './routes/server.ts'
import { libraryRoutes } from './routes/library.ts'
import { workRoutes } from './routes/works.ts'
import { captureRoutes } from './routes/captures.ts'
import { transferRoutes } from './routes/transfer.ts'
import { guard, requireUser } from './routes/guard.ts'

/** Arma la API: qué grupos de rutas hay y en qué orden. Cada grupo vive en `routes/`. */
export function createApp(db: DB, opts: { dataDir: string; ip?: (c: Context) => string; secureCookie?: boolean }) {
  const app = new Hono<Env>()
  app.use(compress())
  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: e.message }, e.status)
    console.error(e)
    return c.json({ error: 'Error interno' }, 500)
  })
  guard(app)

  const session = (c: Context, s: { token: string; maxAge?: number }) =>
    setCookie(c, COOKIE, s.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: s.maxAge,
      secure:
        opts.secureCookie ??
        (c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:'),
    })
  const kit: Kit = { db, dataDir: opts.dataDir, ip: c => opts.ip?.(c) ?? 'local', session }

  // Sin sesión. El orden cuenta: lo que se registre después de `requireUser` la exige.
  sessionRoutes(app, kit)
  hookRoutes(app, kit)
  scrobbleRoutes(app, kit)
  pickerRoutes(app, kit)
  publicRoutes(app, kit)

  requireUser(app, kit)
  profileRoutes(app, kit)
  socialRoutes(app, kit)
  musicRoutes(app, kit)
  bulkRoutes(app, kit)
  linkRoutes(app, kit)
  accountRoutes(app, kit)
  serverRoutes(app, kit)
  libraryRoutes(app, kit)
  workRoutes(app, kit)
  captureRoutes(app, kit)
  transferRoutes(app, kit)

  app.all('/api/*', () => {
    throw new AppError(404, 'No existe')
  })
  return app
}

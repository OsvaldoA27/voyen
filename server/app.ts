import { Hono, type Context } from 'hono'
import { setCookie } from 'hono/cookie'
import { compress } from 'hono/compress'
import type { DB } from './core/db.ts'
import { bulkRoutes } from './routes/bulk.ts'
import { linkRoutes, musicRoutes, scrobbleRoutes } from './routes/music.ts'
import { config } from './core/config.ts'
import { PROVIDERS } from './sources/providers.ts'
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
import { closeRoute, quota } from './routes/cloud.ts'
import { guard, requireUser } from './routes/guard.ts'

export function base() {
  const app = new Hono<Env>()
  app.use(compress())
  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: e.message }, e.status)
    console.error(e)
    return c.json({ error: 'Error interno' }, 500)
  })
  guard(app)
  return app
}
export const nothing = (app: Hono<Env>) =>
  app.all('/api/*', () => {
    throw new AppError(404, 'No existe')
  })

/**
 * Solo lo que se comparte: páginas públicas y enlaces, de lectura y sin sesión. Es para un puerto que sí da a internet:
 * lo privado no está escondido detrás de un permiso, ahí no existe.
 */
export function createPublicApp(db: DB, { dataDir }: { dataDir: string }) {
  const app = base()
  app.get('/api/health', c => c.json({ ok: true, app: 'voyen', api: 1 }))
  app.get('/api/state', c =>
    c.json({ setup: false, signedIn: false, home: false, publicOnly: true, source: config(db).sourceUrl }),
  )
  app.get('/api/credits', c => c.json(Object.values(PROVIDERS).map(p => p.credit)))
  publicRoutes(app, { db, dataDir, ip: () => '', session: () => {} })
  nothing(app)
  return app
}

/** Arma la API: qué grupos de rutas hay y en qué orden. Cada grupo vive en `routes/`. */
export function createApp(
  db: DB,
  opts: { dataDir: string; ip?: (c: Context) => string; secureCookie?: boolean; cloud?: Kit['cloud'] },
) {
  const app = base()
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
  const kit: Kit = { db, dataDir: opts.dataDir, ip: c => opts.ip?.(c) ?? 'local', session, cloud: opts.cloud }

  if (opts.cloud) quota(app, opts.cloud)
  // Sin sesión. El orden cuenta: lo que se registre después de `requireUser` la exige.
  sessionRoutes(app, kit)
  hookRoutes(app, kit)
  scrobbleRoutes(app, kit)
  pickerRoutes(app, kit)
  publicRoutes(app, kit)

  requireUser(app, kit)
  if (opts.cloud) closeRoute(app, kit)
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
  nothing(app)
  return app
}

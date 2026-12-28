import { Settings } from './account.ts'
import { getCookie } from 'hono/cookie'
import { z } from 'zod'
import { now } from '../core/db.ts'
import * as auth from '../core/auth.ts'
import { config } from '../core/config.ts'
import { PROVIDERS } from '../sources/providers.ts'
import { AppError } from '../core/errors.ts'
import { COOKIE, type Kit, Password, body, str, type App } from './http.ts'

/** Lo que responde sin haber entrado. */
export function sessionRoutes(app: App, { db, ip, session, cloud }: Kit) {
  const hasUser = () => !!db.get('select 1 from users')
  app.get('/api/health', c => {
    db.get('select 1')
    // Una app externa confirma aquí que habla con un Voyen y qué versión de API tiene.
    return c.json({ ok: true, app: 'voyen', api: 1 })
  })
  app.get('/api/state', c => {
    const t = getCookie(c, COOKIE),
      s = t ? auth.sessionOf(db, t) : undefined
    return c.json({
      setup: !hasUser(),
      signedIn: !!s?.user,
      /** Equipo de la casa: se elige perfil al abrir. */
      home: !!s?.home,
      // La AGPL pide ofrecer el código a quien usa por red una versión modificada.
      source: config(db).sourceUrl || null,
      hosted: !!cloud,
    })
  })
  app.get('/api/credits', c => c.json(Object.values(PROVIDERS).map(p => p.credit)))
  app.post('/api/setup', async c => {
    const b = await body(
      c,
      z.object({ username: str(40).min(2), password: Password, tz: Settings.shape.tz, lang: Settings.shape.lang }),
    )
    if (hasUser()) throw new AppError(409, 'Voyen ya tiene dueño')
    const h = await auth.hashPassword(b.password)
    const uid = db.tx(() => {
      if (hasUser()) throw new AppError(409, 'Voyen ya tiene dueño')
      return Number(
        db.run(
          "insert into users(username,name,role,password_hash,settings,created_at) values(?,?,'admin',?,?,?)",
          b.username,
          b.username,
          h,
          JSON.stringify({ tz: b.tz ?? 'UTC', lang: b.lang ?? 'es' }),
          now(),
        ).lastInsertRowid,
      )
    })
    session(c, auth.openSession(db, uid))
    return c.json({ ok: true }, 201)
  })
  app.post('/api/login', async c => {
    const b = await body(
      c,
      z.object({
        username: str(40),
        password: z.string().max(200),
        device: str(60).min(1).optional(),
        keep: z.boolean().default(true),
      }),
    )
    const s = await auth.login(db, b.username, b.password, ip(c), b.keep)
    // Una app instalada no usa cookies: recibe un acceso propio, que se revoca en Ajustes.
    if (b.device) {
      const uid = auth.sessionOf(db, s.token)!.user!
      auth.closeSession(db, s.token)
      return c.json(auth.createToken(db, uid, b.device), 201)
    }
    session(c, s)
    return c.json({ ok: true })
  })
}

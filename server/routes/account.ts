import { getCookie, deleteCookie } from 'hono/cookie'
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
import * as auth from '../core/auth.ts'
import * as lib from '../library/index.ts'
import { hasMusic } from '../library/music.ts'
import { changes, undo } from '../assistant/assistant.ts'
import { config } from '../core/config.ts'
import { send } from '../library/notices.ts'
import { PROVIDERS, ctxFor } from '../sources/providers.ts'
import { checkTmdb } from '../sources/providers/tmdb.ts'
import { AppError } from '../core/errors.ts'
import { validTz } from '../core/text.ts'
import {
  COOKIE,
  type Kit,
  type Role,
  Password,
  U,
  adult,
  body,
  httpUrl,
  id,
  num,
  owner,
  str,
  type App,
} from './http.ts'

export const Settings = z
  .object({
    tz: z.string().refine(validTz, 'Zona horaria no válida'),
    lang: z.enum(['es', 'en']),
    theme: z.enum(['auto', 'light', 'dark']),
    region: z.string().regex(/^[A-Z]{2}$/),
    tmdbKey: z
      .string()
      .trim()
      .max(400)
      .regex(/^[\w.-]*$/),
    notifyUrl: httpUrl.or(z.literal('')),
    /** Lo que ven los demás perfiles de la casa. Sin decidirlo, nada. */
    shareHome: z.enum(['none', 'planned']),
    /** Si otro perfil puede anotar aquí lo que vieron juntos. */
    togetherLog: z.boolean(),
    /** Guías y avisos de bienvenida que este perfil ya vio. */
    guides: z.array(str(40)).max(100),
    /** No enseñar el título de los episodios sin ver. */
    hideTitles: z.boolean(),
    /** Filtros de la biblioteca guardados con nombre. */
    views: z.array(z.object({ name: str(40).min(1), query: str(500).min(1) })).max(20),
    /** Meta del año por tipo: cuántas obras quiero terminar. */
    goals: z
      .record(str(40), z.number().int().min(1).max(9999))
      .refine(g => Object.keys(g).length <= 20, 'Demasiadas metas'),
  })
  .partial()

export function accountRoutes(app: App, { db, cloud }: Kit) {
  app.post('/api/logout', owner, c => {
    auth.closeSession(db, getCookie(c, COOKIE)!)
    deleteCookie(c, COOKIE, { path: '/' })
    return c.json({ ok: true })
  })
  app.get('/api/me', c => {
    const u = db.get('select username,name,role,color,settings,password_hash,pin_hash from users where id=?', U(c))!,
      { tmdbKey, notifiedDay, notifyUrl, calendarKey, ...s } = JSON.parse(u.settings)
    return c.json({
      id: U(c),
      username: u.username as string,
      name: u.name as string,
      role: u.role as Role,
      color: u.color as number,
      hasPin: !!u.pin_hash,
      hasPassword: !!u.password_hash,
      /** Perfiles de la instalación: con uno solo la app no enseña nada de esto. */
      profiles: db.get('select count(*) n from users')!.n as number,
      settings: { tz: 'UTC', lang: 'es', theme: 'auto', region: 'MX', ...s } as {
        tz: string
        lang: 'es' | 'en'
        theme: 'auto' | 'light' | 'dark'
        region: string
        shareHome?: 'none' | 'planned'
        togetherLog?: boolean
        goals?: Record<string, number>
        guides?: string[]
      },
      // Son direcciones con llave: un acceso externo no las necesita.
      private:
        c.get('via') === 'session' && u.role !== 'child'
          ? {
              notifyUrl: (notifyUrl as string) || '',
              calendarKey: (calendarKey as string) || null,
              server: u.role === 'admin' && !cloud ? config(db) : null,
            }
          : null,
      /** Sin nada escuchado, la app no enseña la sección. */
      music: hasMusic(db, U(c)),
      /** Cuánta gente sigo: sin nadie, la app no enseña la sección. */
      follows: db.get('select count(*) n from follows where user_id=?', U(c))!.n as number,
      publicUrl: config(db).publicUrl,
      hasTmdb: !!ctxFor(db, U(c)).tmdbKey,
      kinds: lib.allKinds(db),
      credits: Object.values(PROVIDERS).map(p => p.credit),
    })
  })
  app.patch('/api/me/settings', owner, async c => {
    const b = await body(c, Settings)
    if (c.get('role') === 'child' && ('tmdbKey' in b || 'notifyUrl' in b))
      throw new AppError(403, 'Un perfil infantil no puede hacer esto')
    const cur = JSON.parse(db.get('select settings from users where id=?', U(c))!.settings)
    db.run('update users set settings=? where id=?', JSON.stringify({ ...cur, ...b }), U(c))
    return c.json({ ok: true })
  })
  const setCalendar = (uid: number, k: string | null) =>
    db.run("update users set settings=json_set(settings,'$.calendarKey',?) where id=?", k, uid)
  app.post('/api/me/calendar', adult, c => {
    setCalendar(U(c), randomBytes(24).toString('hex'))
    return c.json({ ok: true }, 201)
  })
  app.delete('/api/me/calendar', adult, c => {
    setCalendar(U(c), null)
    return c.json({ ok: true })
  })
  app.post('/api/me/tmdb-test', adult, async c => {
    await checkTmdb(ctxFor(db, U(c)))
    return c.json({ ok: true })
  })
  app.post('/api/me/notify-test', adult, async c => {
    const { notifyUrl, lang } = JSON.parse(db.get('select settings from users where id=?', U(c))!.settings)
    if (!notifyUrl) throw new AppError(422, 'Primero guarda una dirección')
    await send(notifyUrl, lang === 'en' ? 'Voyen: notices work' : 'Voyen: los avisos funcionan')
    return c.json({ ok: true })
  })
  app.post('/api/me/password', adult, async c => {
    const b = await body(c, z.object({ current: z.string().max(200), next: Password }))
    await auth.changePassword(db, U(c), b.current, b.next, getCookie(c, COOKIE))
    return c.json({ ok: true })
  })
  app.get('/api/tokens', adult, c =>
    c.json(
      db.all(
        'select id,name,scope,created_at as createdAt,last_used_at as lastUsedAt from tokens where user_id=? order by id desc',
        U(c),
      ),
    ),
  )
  app.post('/api/tokens', adult, async c => {
    const b = await body(c, z.object({ name: str(60).min(1), scope: z.enum(auth.SCOPES).default('app') }))
    return c.json(auth.createToken(db, U(c), b.name, b.scope), 201)
  })
  app.get('/api/ai-changes', adult, c => c.json(changes(db, U(c))))
  app.post('/api/ai-changes/:id/undo', adult, c => c.json(undo(db, U(c), id(c))))
  app.delete('/api/tokens/:id', adult, c => {
    db.run('delete from tokens where id=? and user_id=?', id(c), U(c))
    return c.json({ ok: true })
  })
  app.post('/api/subscriptions', adult, async c => {
    const b = await body(
      c,
      z.object({ platform: str(80).min(1), price: num, currency: z.string().regex(/^[A-Z]{3}$/) }),
    )
    db.run(
      'insert into subscriptions(user_id,platform,price,currency) values(?,?,?,?)',
      U(c),
      b.platform,
      b.price,
      b.currency,
    )
    return c.json({ ok: true }, 201)
  })
  app.delete('/api/subscriptions/:id', adult, c => {
    db.run('delete from subscriptions where id=? and user_id=?', id(c), U(c))
    return c.json({ ok: true })
  })
}

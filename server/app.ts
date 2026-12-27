import { Hono, type Context } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { z } from 'zod'
import { createReadStream, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { type DB, now } from './db.ts'
import * as auth from './auth.ts'
import * as lib from './library.ts'
import * as cap from './capture.ts'
import * as imp from './importers.ts'
import * as jobs from './jobs.ts'
import { stats } from './stats.ts'
import { groups } from './groups.ts'
import { changes, undo } from './assistant.ts'
import { mcp } from './mcp.ts'
import { config, saveConfig } from './config.ts'
import { calendar, send } from './notices.ts'
import { exportAll, exportCsv, restoreAll } from './portability.ts'
import { PROVIDERS, SEARCHABLE, checkTmdb, ctxFor, searchAll } from './providers.ts'
import { BUILTIN, STATUSES } from './kinds.ts'
import { AppError } from './errors.ts'
import { norm, validTz } from './text.ts'

type Env = { Variables: { user: number; via: 'session' | 'token' } }
const COOKIE = 'voyen_session'

const str = (max: number) => z.string().trim().max(max)
const opt = (max: number) => str(max).nullish()
const httpUrl = str(2000).refine(u => /^https?:\/\//i.test(u) && URL.canParse(u), 'Debe empezar con http:// o https://')
const optUrl = httpUrl.nullish().or(z.literal('').transform(() => null))
const num = z.number().min(0).max(1e6)
const date = z.string().refine(s => !Number.isNaN(Date.parse(s)), 'Fecha no válida')
const stars = z.number().min(0.5).max(5).multipleOf(0.5)
const Log = z.object({
  season: num.int().nullish(),
  numberFrom: num.nullish(),
  number: num.nullish(),
  label: opt(500),
  minutes: num.nullish(),
  at: date.nullish(),
  platform: opt(80),
  device: opt(80),
  companions: opt(200),
  note: opt(5000),
  url: optUrl,
  rating: stars.nullish(),
})
// `clientId` lo inventa quien registra sin conexión: reenviar el mismo no duplica.
const NewLog = Log.extend({ clientId: z.uuid().optional() })
const ExtIds = z.array(z.object({ provider: str(40), externalId: str(300) })).max(10)
const Capture = Log.extend({
  kind: str(40),
  title: str(500).min(1),
  creator: opt(300),
  coverUrl: optUrl,
  year: num.int().nullish(),
  externalIds: ExtIds.optional(),
  source: z
    .string()
    .regex(/^[a-z-]{1,30}$/)
    .optional(),
})
const Manual = z.object({
  kind: str(40),
  title: str(500).min(1),
  year: num.int().nullish(),
  creator: opt(300),
  total: num.nullish(),
  runtime: num.nullish(),
  coverUrl: optUrl,
  summary: opt(5000),
  url: optUrl,
})
const Settings = z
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
  })
  .partial()
const Password = z.string().min(10, 'Usa al menos 10 caracteres').max(200)

export function createApp(db: DB, opts: { dataDir: string; ip?: (c: Context) => string; secureCookie?: boolean }) {
  const app = new Hono<Env>()
  app.use(compress())
  const body = async <T extends z.ZodType>(c: Context, s: T): Promise<z.output<T>> => {
    let j: unknown
    try {
      j = await c.req.json()
    } catch {
      throw new AppError(400, 'El cuerpo no es JSON válido')
    }
    const r = s.safeParse(j)
    if (!r.success) {
      const i = r.error.issues[0]
      throw new AppError(422, `${i.path.join('.') || 'datos'}: ${i.message}`)
    }
    return r.data
  }
  const id = (c: Context, k = 'id') => {
    const n = Number(c.req.param(k))
    if (!Number.isSafeInteger(n) || n < 1) throw new AppError(404, 'No existe')
    return n
  }

  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: e.message }, e.status)
    console.error(e)
    return c.json({ error: 'Error interno' }, 500)
  })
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
  const big = bodyLimit({
    maxSize: 200 * 2 ** 20,
    onError: () => {
      throw new AppError(422, 'El archivo pasa de 200 MB')
    },
  })
  const small = bodyLimit({
    maxSize: 2 ** 20,
    onError: () => {
      throw new AppError(422, 'Datos demasiado grandes')
    },
  })
  app.use('/api/*', (c, next) => (/^\/api\/(import|restore)/.test(c.req.path) ? big(c, next) : small(c, next)))
  app.use('/api/*', async (c, next) => {
    if (!/^\/api\/(covers|backdrops)\//.test(c.req.path)) c.header('cache-control', 'no-store')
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

  // ---------- Público ----------
  const session = (c: Context, s: { token: string; maxAge: number }) =>
    setCookie(c, COOKIE, s.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: s.maxAge,
      secure:
        opts.secureCookie ??
        (c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:'),
    })
  const hasUser = () => !!db.get('select 1 from users')
  app.get('/api/health', c => {
    db.get('select 1')
    // Una app externa confirma aquí que habla con un Voyen y qué versión de API tiene.
    return c.json({ ok: true, app: 'voyen', api: 1 })
  })
  app.get('/api/state', c => {
    const t = getCookie(c, COOKIE)
    return c.json({
      setup: !hasUser(),
      signedIn: !!(t && auth.userBySession(db, t)), // La AGPL pide ofrecer el código a quien usa por red una versión modificada.
      source: config(db).sourceUrl || null,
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
          'insert into users(username,password_hash,settings,created_at) values(?,?,?,?)',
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
      z.object({ username: str(40), password: z.string().max(200), device: str(60).min(1).optional() }),
    )
    const s = await auth.login(db, b.username, b.password, opts.ip?.(c) ?? 'local')
    // Una app instalada no usa cookies: recibe un acceso propio, que se revoca en Ajustes.
    if (b.device) {
      const uid = auth.userBySession(db, s.token)!
      auth.closeSession(db, s.token)
      return c.json(auth.createToken(db, uid, b.device), 201)
    }
    session(c, s)
    return c.json({ ok: true })
  })

  // ---------- Webhooks: el token va en la URL porque Plex no permite cabeceras ----------
  app.post('/api/hooks/:source', async c => {
    const uid = auth.userByToken(db, c.req.query('token') ?? '')
    if (!uid) throw new AppError(401, 'Token no válido')
    const src = c.req.param('source')
    let data: any
    try {
      data = src === 'plex' ? JSON.parse(String((await c.req.parseBody()).payload)) : JSON.parse(await c.req.text())
    } catch {
      throw new AppError(400, 'Contenido no válido')
    }
    const x = src === 'plex' ? cap.fromPlex(data) : src === 'jellyfin' ? cap.fromJellyfin(data) : null
    if (src !== 'plex' && src !== 'jellyfin') throw new AppError(404, 'No existe')
    if (!x) return c.json({ status: 'skipped' })
    const ok = Capture.extend({ source: z.string() }).safeParse(x)
    if (!ok.success) throw new AppError(422, 'Contenido incompleto')
    return c.json(cap.capture(db, uid, ok.data))
  })

  // Las apps de calendario no mandan cabeceras: la dirección es la llave y solo deja leer los estrenos.
  app.get('/api/calendar/:file', c => {
    const k = /^([a-f0-9]{48})\.ics$/.exec(c.req.param('file'))?.[1],
      u = k && db.get("select id from users where json_extract(settings,'$.calendarKey')=?", k)
    if (!u) throw new AppError(404, 'No existe')
    return c.body(calendar(db, u.id), 200, { 'content-type': 'text/calendar; charset=utf-8' })
  })

  // ---------- Asistentes de IA ----------
  app.all('/api/mcp', c => {
    if (c.req.method !== 'POST') return c.body(null, 405, { allow: 'POST' })
    // Una página ajena abierta en el navegador no debe poder hablar con un Voyen local.
    const origin = c.req.header('origin')
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== c.req.header('host')))
      throw new AppError(403, 'Origen no permitido')
    const a = auth.accessOf(db, /^Bearer (.+)$/i.exec(c.req.header('authorization') ?? '')?.[1] ?? '')
    if (!a || a.scope === 'app')
      return c.json({ error: 'Usa un acceso para asistentes, creado en Ajustes' }, 401, {
        'www-authenticate': 'Bearer',
      })
    return mcp(c, db, a)
  })

  // ---------- Con sesión o token ----------
  app.use('/api/*', async (c, next) => {
    const bearer = /^Bearer (.+)$/i.exec(c.req.header('authorization') ?? '')?.[1],
      cookie = getCookie(c, COOKIE)
    const uid = bearer ? auth.userByToken(db, bearer) : cookie ? auth.userBySession(db, cookie) : undefined
    if (!uid) throw new AppError(401, 'Inicia sesión')
    c.set('user', uid)
    c.set('via', bearer ? 'token' : 'session')
    await next()
  })
  // Un token filtrado no debe poder tomar la cuenta.
  const owner = async (c: Context<Env>, next: () => Promise<void>) => {
    if (c.get('via') !== 'session') throw new AppError(403, 'Solo desde la app')
    await next()
  }
  const U = (c: Context<Env>) => c.get('user')

  app.post('/api/logout', owner, c => {
    auth.closeSession(db, getCookie(c, COOKIE)!)
    deleteCookie(c, COOKIE, { path: '/' })
    return c.json({ ok: true })
  })
  app.get('/api/me', c => {
    const u = db.get('select username,settings from users where id=?', U(c))!,
      { tmdbKey, notifiedDay, notifyUrl, calendarKey, ...s } = JSON.parse(u.settings)
    return c.json({
      username: u.username as string,
      settings: { tz: 'UTC', lang: 'es', theme: 'auto', region: 'MX', ...s } as {
        tz: string
        lang: 'es' | 'en'
        theme: 'auto' | 'light' | 'dark'
        region: string
      },
      // Son direcciones con llave: un acceso externo no las necesita.
      private:
        c.get('via') === 'session'
          ? { notifyUrl: (notifyUrl as string) || '', calendarKey: (calendarKey as string) || null, server: config(db) }
          : null,
      hasTmdb: !!(tmdbKey || process.env.TMDB_KEY),
      kinds: lib.allKinds(db),
      credits: Object.values(PROVIDERS).map(p => p.credit),
    })
  })
  app.patch('/api/me/settings', owner, async c => {
    const b = await body(c, Settings),
      cur = JSON.parse(db.get('select settings from users where id=?', U(c))!.settings)
    db.run('update users set settings=? where id=?', JSON.stringify({ ...cur, ...b }), U(c))
    return c.json({ ok: true })
  })
  const setCalendar = (uid: number, k: string | null) =>
    db.run("update users set settings=json_set(settings,'$.calendarKey',?) where id=?", k, uid)
  app.post('/api/me/calendar', owner, c => {
    setCalendar(U(c), randomBytes(24).toString('hex'))
    return c.json({ ok: true }, 201)
  })
  app.delete('/api/me/calendar', owner, c => {
    setCalendar(U(c), null)
    return c.json({ ok: true })
  })
  app.post('/api/me/tmdb-test', owner, async c => {
    await checkTmdb(ctxFor(db, U(c)))
    return c.json({ ok: true })
  })
  app.patch('/api/server', owner, async c => {
    saveConfig(
      db,
      await body(
        c,
        z.object({ contact: str(120), sourceUrl: httpUrl.or(z.literal('')), trustProxy: z.boolean() }).partial(),
      ),
    )
    return c.json({ ok: true })
  })
  app.post('/api/me/notify-test', owner, async c => {
    const { notifyUrl, lang } = JSON.parse(db.get('select settings from users where id=?', U(c))!.settings)
    if (!notifyUrl) throw new AppError(422, 'Primero guarda una dirección')
    await send(notifyUrl, lang === 'en' ? 'Voyen: notices work' : 'Voyen: los avisos funcionan')
    return c.json({ ok: true })
  })
  app.post('/api/me/password', owner, async c => {
    const b = await body(c, z.object({ current: z.string().max(200), next: Password }))
    await auth.changePassword(db, U(c), b.current, b.next, getCookie(c, COOKIE))
    return c.json({ ok: true })
  })
  app.get('/api/tokens', owner, c =>
    c.json(
      db.all(
        'select id,name,scope,created_at as createdAt,last_used_at as lastUsedAt from tokens where user_id=? order by id desc',
        U(c),
      ),
    ),
  )
  app.post('/api/tokens', owner, async c => {
    const b = await body(c, z.object({ name: str(60).min(1), scope: z.enum(auth.SCOPES).default('app') }))
    return c.json(auth.createToken(db, U(c), b.name, b.scope), 201)
  })
  app.get('/api/ai-changes', owner, c => c.json(changes(db, U(c))))
  app.post('/api/ai-changes/:id/undo', owner, c => c.json(undo(db, U(c), id(c))))
  app.delete('/api/tokens/:id', owner, c => {
    db.run('delete from tokens where id=? and user_id=?', id(c), U(c))
    return c.json({ ok: true })
  })

  app.get('/api/home', c => c.json(lib.home(db, U(c))))
  app.get('/api/search', async c => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 300),
      kind = c.req.query('kind')
    if (q.length < 2) return c.json({ library: [], items: [], failed: [] })
    const isUrl = /^https?:\/\//.test(q),
      kinds = isUrl ? ['video'] : kind ? [kind] : SEARCHABLE.filter(k => k !== 'video')
    const r = await searchAll(
      q,
      kinds.filter(k => SEARCHABLE.includes(k) || k === 'comic'),
      ctxFor(db, U(c)),
    )
    const owned = new Map(
      db
        .all(
          'select x.provider,x.external_id,x.work_id from external_ids x join entries e on e.work_id=x.work_id and e.user_id=?',
          U(c),
        )
        .map(x => [`${x.provider}:${x.external_id}`, x.work_id as number]),
    )
    return c.json({
      library: isUrl ? [] : lib.library(db, U(c), { q, kind, limit: 6 }).items,
      items: r.items.map(x => ({ ...x, workId: owned.get(`${x.provider}:${x.externalId}`) ?? null })),
      failed: r.failed,
    })
  })

  app.post('/api/works', async c => {
    const b = await body(
      c,
      z
        .object({ status: z.enum(STATUSES).default('planned') })
        .and(
          z.union([
            z.object({ provider: str(40), externalId: str(2000), kind: str(40) }),
            z.object({ manual: Manual }),
          ]),
        ),
    )
    let wid: number
    if ('manual' in b) {
      const m = b.manual
      wid = lib.saveWork(db, { ...m, links: m.url ? [{ label: new URL(m.url).host, url: m.url }] : [] })
    } else {
      const known = db.get(
        'select work_id from external_ids where provider=? and external_id=?',
        b.provider,
        b.externalId,
      )?.work_id
      wid = known ?? lib.saveWork(db, await jobs.fetchDetails(b.provider, b.externalId, b.kind, ctxFor(db, U(c))))
    }
    lib.ensureEntry(db, U(c), wid, b.status)
    return c.json({ id: wid }, 201)
  })
  app.get('/api/library', c => {
    const q = c.req.query(),
      n = (v: string | undefined, d: number, max: number) => Math.min(max, Math.max(0, Math.trunc(Number(v ?? d)) || 0))
    return c.json(
      lib.library(db, U(c), {
        kind: q.kind,
        status: q.status,
        q: q.q,
        tag: q.tag,
        platform: q.platform,
        favorite: q.favorite === '1',
        sort: q.sort,
        limit: n(q.limit, 60, 200) || 60,
        offset: n(q.offset, 0, 1e6),
      }),
    )
  })
  app.get('/api/groups', c => c.json(groups(db, U(c), c.req.query('by') === 'saga' ? 'saga' : 'platform')))
  app.get('/api/facets', c =>
    c.json({
      platforms: db
        .all(
          'select platform v, count(*) n from events where user_id=? and platform is not null group by platform collate nocase order by n desc limit 40',
          U(c),
        )
        .map(r => r.v as string),
      devices: db
        .all(
          'select device v, count(*) n from events where user_id=? and device is not null group by device collate nocase order by n desc limit 20',
          U(c),
        )
        .map(r => r.v as string),
      companions: db
        .all(
          'select companions v, count(*) n from events where user_id=? and companions is not null group by companions collate nocase order by n desc limit 20',
          U(c),
        )
        .map(r => r.v as string),
      tags: db
        .all(
          'select j.value v, count(*) n from entries e, json_each(e.tags) j where e.user_id=? group by 1 order by n desc limit 60',
          U(c),
        )
        .map(r => r.v as string),
      sagas: db
        .all(
          'select distinct saga v from entries where user_id=? and saga is not null order by saga collate nocase',
          U(c),
        )
        .map(r => r.v as string),
      kinds: db.all(
        'select w.kind k, count(*) n from entries e join works w on w.id=e.work_id where e.user_id=? group by 1 order by n desc',
        U(c),
      ) as { k: string; n: number }[],
      statuses: db.all('select status s, count(*) n from entries where user_id=? group by 1', U(c)) as {
        s: string
        n: number
      }[],
    }),
  )
  app.get('/api/works/:id', c => c.json(lib.workDetail(db, U(c), id(c))))
  app.patch('/api/works/:id', async c => {
    const w = id(c),
      b = await body(
        c,
        z
          .object({
            status: z.enum(STATUSES),
            rating: stars.nullable(),
            favorite: z.boolean(),
            notes: str(20000),
            tags: z.array(str(40).min(1)).max(30),
            resumeUrl: optUrl,
            dropReason: opt(300),
            saga: opt(100).transform(v => v || null),
            title: str(500).min(1),
            year: num.int().nullable(),
            creator: opt(300),
            total: num.nullable(),
            runtime: num.nullable(),
            coverUrl: optUrl,
            ended: z.boolean().nullable(),
            kind: str(40),
          })
          .partial(),
      )
    lib.entryRow(db, U(c), w)
    db.tx(() => {
      const set = (t: string, col: string, v: any) =>
        t === 'works'
          ? db.run(`update works set ${col}=? where id=?`, v, w)
          : db.run(`update entries set ${col}=? where user_id=? and work_id=?`, v, U(c), w)
      const E = {
          status: 'status',
          rating: 'rating',
          favorite: 'favorite',
          notes: 'notes',
          tags: 'tags',
          resumeUrl: 'resume_url',
          dropReason: 'drop_reason',
          saga: 'saga',
        } as const,
        W = {
          title: 'title',
          year: 'year',
          creator: 'creator',
          total: 'total',
          runtime: 'runtime',
          coverUrl: 'cover_url',
          ended: 'ended',
          kind: 'kind',
        } as const
      for (const [k, v] of Object.entries(b)) {
        if (v === undefined) continue
        const val = typeof v === 'boolean' ? +v : Array.isArray(v) ? JSON.stringify([...new Set(v)]) : v
        if (k in E) set('entries', E[k as keyof typeof E], val)
        else set('works', W[k as keyof typeof W], val)
      }
      if (b.kind) {
        const g = lib.kindOf(db, b.kind).group
        db.run('update or replace aliases set grp=? where work_id=?', g, w)
      }
      if (b.title) lib.addAlias(db, w, lib.kindOf(db, lib.entryRow(db, U(c), w).kind).group, b.title)
      if ('coverUrl' in b) db.run('update works set cover_file=null where id=?', w)
      if (b.total !== undefined && b.status === undefined) lib.settle(db, U(c), w, false)
      db.run('update entries set updated_at=? where user_id=? and work_id=?', now(), U(c), w)
    })
    return c.json(lib.workDetail(db, U(c), w))
  })
  app.delete('/api/works/:id', c => {
    lib.removeEntry(db, U(c), id(c))
    return c.json({ ok: true })
  })
  app.post('/api/works/:id/events', async c => {
    const { clientId, ...log } = await body(c, NewLog)
    return c.json(lib.logEvent(db, U(c), id(c), { ...log, ...(clientId && { dedupeKey: `client:${clientId}` }) }), 201)
  })
  app.post('/api/works/:id/next', async c =>
    c.json(
      lib.logNext(
        db,
        U(c),
        id(c),
        await body(c, Log.pick({ at: true, platform: true, device: true, companions: true, note: true })),
      ),
      201,
    ),
  )
  app.post('/api/works/:id/restart', c => {
    lib.restart(db, U(c), id(c))
    return c.json({ ok: true })
  })
  app.post('/api/works/:id/refresh', async c => {
    const w = id(c)
    lib.entryRow(db, U(c), w)
    if (!(await jobs.refreshWork(db, w, ctxFor(db, U(c)))))
      throw new AppError(422, 'Esta ficha no tiene una fuente enlazada')
    return c.json({ ok: true })
  })
  app.post('/api/works/:id/link', async c => {
    const w = id(c),
      b = await body(c, z.object({ provider: str(40), externalId: str(2000), kind: str(40) }))
    lib.entryRow(db, U(c), w)
    const other = db.get(
      'select work_id from external_ids where provider=? and external_id=?',
      b.provider,
      b.externalId,
    )?.work_id
    if (other && other !== w) {
      lib.ensureEntry(db, U(c), other)
      lib.mergeWorks(db, U(c), w, other)
      return c.json({ id: other as number })
    }
    const d = await jobs.fetchDetails(b.provider, b.externalId, b.kind, ctxFor(db, U(c)))
    db.run(
      `delete from external_ids where work_id=? and provider in (${Object.keys(PROVIDERS)
        .map(() => '?')
        .join(',')})`,
      w,
      ...Object.keys(PROVIDERS),
    )
    jobs.applyDetails(db, w, d)
    return c.json({ id: w })
  })
  app.post('/api/works/:id/merge', async c => {
    const b = await body(c, z.object({ into: z.number().int().positive() }))
    lib.mergeWorks(db, U(c), id(c), b.into)
    return c.json({ id: b.into })
  })
  for (const [path, art] of [
    ['covers', 'cover'],
    ['backdrops', 'backdrop'],
  ] as const)
    app.get(`/api/${path}/:id`, async c => {
      const f = await jobs.artFile(db, join(opts.dataDir, 'covers'), id(c), art)
      if (!f) return c.body(null, 404)
      const ext = f.split('.').pop()!
      return c.body(Readable.toWeb(createReadStream(f)) as ReadableStream, 200, {
        'content-type': `image/${ext === 'jpg' ? 'jpeg' : ext}`,
        'content-length': String(statSync(f).size),
        'cache-control': 'private, max-age=2592000',
      })
    })

  app.patch('/api/events/:id', async c =>
    c.json({ workId: lib.updateEvent(db, U(c), id(c), await body(c, Log.partial())) }),
  )
  app.delete('/api/events/:id', c => c.json({ workId: lib.deleteEvent(db, U(c), id(c)) }))
  app.get('/api/history', c =>
    c.json(
      lib.history(db, U(c), {
        before: c.req.query('before'),
        kind: c.req.query('kind'),
        q: c.req.query('q')?.trim() || undefined,
        workId: Number(c.req.query('work')) || undefined,
        limit: Math.min(200, Math.max(1, Math.trunc(Number(c.req.query('limit'))) || 60)),
      }),
    ),
  )
  app.get('/api/stats', c => {
    const y = Number(c.req.query('year'))
    return c.json(stats(db, U(c), y >= 1900 && y <= 2200 ? Math.trunc(y) : undefined))
  })

  app.post('/api/captures', async c => {
    const b = await body(c, Capture)
    return c.json(cap.capture(db, U(c), { ...b, source: b.source ?? 'api' }))
  })
  app.get('/api/captures', c => c.json(cap.pending(db, U(c))))
  app.post('/api/captures/:id/resolve', async c => {
    const cid = id(c),
      b = await body(
        c,
        z.union([
          z.object({ workId: z.number().int().positive() }),
          z.object({ provider: str(40), externalId: str(2000), kind: str(40) }),
          z.object({ create: z.literal(true) }),
        ]),
      )
    let w: number
    if ('workId' in b) w = b.workId
    else if ('create' in b) {
      const p = db.get('select payload from captures where id=? and user_id=?', cid, U(c))
      if (!p) throw new AppError(404, 'Ese registro ya se resolvió')
      const x = JSON.parse(p.payload)
      w = lib.saveWork(db, { kind: x.kind, title: x.title, creator: x.creator, year: x.year, coverUrl: x.coverUrl })
    } else
      w =
        db.get('select work_id from external_ids where provider=? and external_id=?', b.provider, b.externalId)
          ?.work_id ?? lib.saveWork(db, await jobs.fetchDetails(b.provider, b.externalId, b.kind, ctxFor(db, U(c))))
    if (!('workId' in b)) lib.ensureEntry(db, U(c), w, 'active')
    return c.json({ workId: w, logged: cap.resolveCapture(db, U(c), cid, w) })
  })
  app.delete('/api/captures/:id', c => {
    cap.dismissCapture(db, U(c), id(c), c.req.query('forever') === '1')
    return c.json({ ok: true })
  })
  app.get('/api/ignored', c =>
    c.json(db.all('select norm from ignored where user_id=? order by norm', U(c)).map(r => r.norm as string)),
  )
  app.delete('/api/ignored/:norm', c => {
    db.run('delete from ignored where user_id=? and norm=?', U(c), c.req.param('norm'))
    return c.json({ ok: true })
  })

  const Import = z.object({
    format: z.enum(imp.FORMATS),
    text: z.string().min(1),
    dateOrder: z.enum(['dmy', 'mdy']).optional(),
  })
  app.post('/api/import/preview', owner, async c => {
    const b = await body(c, Import),
      r = imp.parseImport(b.format, b.text, b)
    return c.json({
      ...imp.previewImport(db, U(c), r.rows),
      skipped: r.skipped,
      dateOrder: r.dateOrder ?? null,
      ambiguous: !!r.ambiguous,
    })
  })
  app.post('/api/import/run', owner, async c => {
    const b = await body(c, Import),
      r = imp.runImport(db, U(c), imp.parseImport(b.format, b.text, b).rows)
    return c.json({ events: r.events, duplicates: r.duplicates, works: r.works })
  })
  app.get('/api/link-job', c => c.json({ job: jobs.jobOf(U(c)), unlinked: jobs.unlinked(db, U(c)).length }))
  app.post('/api/link-job', owner, c => {
    void jobs.linkAll(db, U(c))
    return c.json({ ok: true }, 202)
  })

  const file = (c: Context, data: string, type: string, name: string) =>
    c.body(data, 200, { 'content-type': type, 'content-disposition': `attachment; filename="${name}"` })
  app.get('/api/export.json', owner, c =>
    file(c, JSON.stringify(exportAll(db, U(c)), null, 1), 'application/json', `voyen-${now().slice(0, 10)}.json`),
  )
  app.get('/api/export.csv', owner, c =>
    file(c, exportCsv(db, U(c)), 'text/csv; charset=utf-8', `voyen-${now().slice(0, 10)}.csv`),
  )
  app.post('/api/restore', owner, async c => {
    const d = await c.req.json().catch(() => {
      throw new AppError(400, 'El archivo no es JSON válido')
    })
    jobs.backup(db, join(opts.dataDir, 'backups', 'antes-de-restaurar'), 3)
    return c.json(restoreAll(db, U(c), d))
  })

  app.post('/api/kinds', owner, async c => {
    const b = await body(
        c,
        z.object({
          label: str(30).min(2),
          plural: str(30).min(2),
          unit: str(20),
          mode: z.enum(['once', 'count', 'time']),
          minutes: z.number().min(1).max(1000),
        }),
      ),
      slug = `x-${norm(b.label).replace(/ /g, '-')}`
    if (BUILTIN.some(k => k.slug === slug) || db.get('select 1 from kinds where slug=?', slug))
      throw new AppError(409, 'Ese tipo ya existe')
    db.run('insert into kinds values(?,?,?,?,?,?)', slug, b.label, b.plural, b.unit, b.mode, b.minutes)
    return c.json({ slug }, 201)
  })
  app.delete('/api/kinds/:slug', owner, c => {
    const s = c.req.param('slug')!
    if (db.get('select 1 from works where kind=?', s))
      throw new AppError(409, 'Hay obras de este tipo. Muévelas o bórralas primero')
    db.run('delete from kinds where slug=?', s)
    return c.json({ ok: true })
  })
  app.post('/api/subscriptions', owner, async c => {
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
  app.delete('/api/subscriptions/:id', owner, c => {
    db.run('delete from subscriptions where id=? and user_id=?', id(c), U(c))
    return c.json({ ok: true })
  })

  app.all('/api/*', () => {
    throw new AppError(404, 'No existe')
  })
  return app
}

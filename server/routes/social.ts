import type { Context } from 'hono'
import { createReadStream, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import { z } from 'zod'
import { AppError } from '../errors.ts'
import {
  type App,
  type Env,
  type Kit,
  U,
  adult,
  body,
  httpUrl,
  id,
  opt,
  optUrl,
  owner,
  num,
  parse,
  stars,
  str,
} from '../http.ts'
import { Item, findItem } from '../jobs.ts'
import { allKinds } from '../library.ts'
import * as L from '../lists.ts'
import { safeGet } from '../net.ts'
import * as S from '../shares.ts'
import * as T from '../together.ts'

const People = z.array(z.number().int().positive()).min(1).max(20)
const sendFile = (c: Context, f: string | null, cache: string) =>
  f
    ? c.body(Readable.toWeb(createReadStream(f)) as ReadableStream, 200, {
        'content-type': `image/${f.endsWith('.jpg') ? 'jpeg' : f.split('.').pop()}`,
        'content-length': String(statSync(f).size),
        'cache-control': cache,
      })
    : c.body(null, 404)

/** Lo que cualquiera con el enlace puede ver. Sin sesión, sin buscadores y solo de lectura. */
export function publicRoutes(app: App, { db, dataDir }: Kit) {
  const code = (c: Context) => {
    const k = S.codeIn(c.req.param('code') ?? '')
    if (!k) throw new AppError(404, 'Este enlace ya no existe')
    c.header('x-robots-tag', 'noindex, nofollow')
    return k
  }
  app.get('/api/public/:code', c => {
    const d = S.shared(db, code(c))
    if (c.req.query('download') === '1') c.header('content-disposition', `attachment; filename="voyen-${d.kind}.json"`)
    return c.json(d)
  })
  app.get('/api/public/:code/covers/:id', async c =>
    sendFile(c, await S.sharedCover(db, dataDir, code(c), id(c)), 'public, max-age=86400'),
  )
  app.get('/api/public/:code/card.jpg', async c =>
    c.body(new Uint8Array(await S.shareCard(db, dataDir, code(c))), 200, {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=3600',
    }),
  )
}

export function socialRoutes(app: App, { db }: Kit) {
  // ---------- Listas ----------
  const ListBody = z.object({ name: str(120).min(1), description: str(2000).default('') })
  app.get('/api/lists', c => c.json(L.lists(db, U(c), Number(c.req.query('work')) || undefined)))
  app.post('/api/lists', async c => {
    const b = await body(c, ListBody)
    return c.json({ id: L.createList(db, U(c), b.name, b.description) }, 201)
  })
  app.get('/api/lists/:id', c => c.json(L.listDetail(db, U(c), id(c))))
  app.patch('/api/lists/:id', async c => {
    L.editList(db, U(c), id(c), await body(c, z.object({ name: str(120).min(1), description: str(2000) }).partial()))
    return c.json({ ok: true })
  })
  app.delete('/api/lists/:id', c => {
    L.removeList(db, U(c), id(c))
    return c.json({ ok: true })
  })
  app.post('/api/lists/:id/items', async c => {
    const b = await body(c, z.object({ workId: z.number().int().positive() }))
    L.addToList(db, U(c), id(c), b.workId)
    return c.json({ ok: true }, 201)
  })
  app.put('/api/lists/:id/order', async c => {
    L.orderList(db, U(c), id(c), await body(c, z.array(z.number().int().positive()).max(1000)))
    return c.json({ ok: true })
  })
  app.patch('/api/lists/:id/items/:work', async c => {
    const b = await body(c, z.object({ note: str(1000) }))
    L.noteInList(db, U(c), id(c), id(c, 'work'), b.note)
    return c.json({ ok: true })
  })
  app.delete('/api/lists/:id/items/:work', c => {
    L.dropFromList(db, U(c), id(c), id(c, 'work'))
    return c.json({ ok: true })
  })

  // ---------- Entre perfiles ----------
  app.get('/api/tonight', c => {
    const q = c.req.query(),
      who = (q.with ?? '').split(',').filter(Boolean).map(Number)
    return c.json(
      T.tonight(db, U(c), who.length ? parse(People, who) : [], {
        kind: q.kind || undefined,
        minutes: Number(q.minutes) || undefined,
        platform: q.platform || undefined,
      }),
    )
  })
  const Together = z.object({
    with: People,
    season: num.int().nullish(),
    numberFrom: num.nullish(),
    number: num.nullish(),
    label: opt(500),
    minutes: num.nullish(),
    at: z
      .string()
      .refine(s => !Number.isNaN(Date.parse(s)), 'Fecha no válida')
      .nullish(),
    platform: opt(80),
    device: opt(80),
    companions: opt(200),
    note: opt(5000),
    url: optUrl,
    rating: stars.nullish(),
  })
  app.post('/api/works/:id/together', owner, async c => {
    const { with: who, ...log } = await body(c, Together)
    return c.json(T.logTogether(db, U(c), id(c), log, who), 201)
  })
  app.post('/api/works/:id/suggest', owner, async c => {
    const b = await body(c, z.object({ to: People, note: str(300).default('') }))
    return c.json({ sent: T.suggest(db, U(c), id(c), b.to, b.note) })
  })
  app.get('/api/suggestions', c => c.json(T.suggestions(db, U(c))))
  app.post('/api/suggestions/:id', async c => {
    const b = await body(c, z.object({ action: z.enum(['planned', 'done', 'no']) }))
    return c.json(T.answer(db, U(c), id(c), b.action))
  })

  // ---------- Enlaces públicos ----------
  app.get('/api/shares', adult, c => c.json(S.shares(db, U(c))))
  app.post('/api/shares', adult, async c => c.json(S.createShare(db, U(c), await body(c, S.ShareInput)), 201))
  app.delete('/api/shares/:id', adult, c => {
    S.removeShare(db, U(c), id(c))
    return c.json({ ok: true })
  })

  // ---------- Recibir de otro Voyen ----------
  const known = (kind: string) => allKinds(db).some(k => k.slug === kind)
  const mark = (c: Context<Env>, d: S.Shared, origin: string | null) => ({
    ...d,
    items: d.items.map(i => ({
      ...i,
      // La portada se pide al catálogo o al Voyen de quien compartió, nunca a una dirección que venga en los datos.
      coverUrl: i.coverUrl ?? null,
      workId: findItem(db, U(c), i) ?? null,
      // Un tipo propio de otra instalación aquí no existe.
      known: !!known(i.kind),
    })),
    origin,
  })
  app.post('/api/receive/preview', owner, async c => {
    const b = await body(c, z.union([z.object({ url: httpUrl }), z.object({ file: z.unknown() })]))
    if (!('url' in b)) {
      const r = S.Shared.safeParse(b.file)
      if (!r.success) throw new AppError(422, 'Ese archivo no es una lista de Voyen')
      return c.json(mark(c, r.data, null))
    }
    const u = new URL(b.url),
      code = /\/c\/[^/]+$/.test(u.pathname) && S.codeIn(u.pathname)
    if (!code) throw new AppError(422, 'Ese enlace no es de Voyen')
    // Un enlace de este mismo Voyen se lee aquí: pedirlo por la red fallaría por ser una dirección local.
    // Basta con que el código exista; detrás de un proxy el nombre del servidor puede no coincidir.
    if (db.get('select 1 from shares where code=?', code)) return c.json(mark(c, S.shared(db, code), u.origin))
    const at = u.pathname.slice(0, u.pathname.lastIndexOf('/c/'))
    let j: unknown
    try {
      j = JSON.parse(
        (
          await safeGet(`${u.origin}${at}/api/public/${code}`, { maxBytes: 4e6, accept: /^application\/json$/ })
        ).body.toString(),
      )
    } catch (e) {
      if (e instanceof AppError && e.message === 'Dirección no permitida')
        throw new AppError(422, 'Ese Voyen está en una red privada. Pide la lista como archivo')
      throw e instanceof AppError ? e : new AppError(422, 'Ese enlace no es de Voyen')
    }
    const r = S.Shared.safeParse(j)
    if (!r.success) throw new AppError(422, 'Ese enlace no es de Voyen, o es de una versión que no se entiende')
    return c.json(mark(c, r.data, u.origin))
  })
  app.post('/api/receive', owner, async c => {
    const b = await body(
      c,
      z.object({
        items: z.array(Item).min(1).max(1000),
        action: z.enum(['planned', 'done']),
        by: opt(60),
        /** Nombre de una lista nueva donde quedan en el mismo orden. */
        list: opt(120),
      }),
    )
    const good = b.items.filter(i => known(i.kind))
    if (!good.length) throw new AppError(422, 'Este Voyen no tiene ese tipo de obra')
    const ids = db.tx(() => {
      const all = good.map(i => T.take(db, U(c), i, b.action, b.by || undefined))
      if (b.list) {
        const l = L.createList(db, U(c), b.list)
        for (const w of new Set(all)) L.addToList(db, U(c), l, w)
        return { ids: all, list: l }
      }
      return { ids: all, list: null }
    })
    return c.json(ids, 201)
  })
}

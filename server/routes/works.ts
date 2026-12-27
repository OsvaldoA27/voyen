import { z } from 'zod'
import { join } from 'node:path'
import * as lib from '../library/index.ts'
import { sendFile } from './files.ts'
import * as jobs from '../sources/jobs.ts'

import { PROVIDERS, ctxFor } from '../sources/providers.ts'
import { STATUSES } from '../library/kinds.ts'
import { AppError } from '../core/errors.ts'
import { type Kit, U, body, id, num, opt, optUrl, stars, str, type App } from './http.ts'
import { FromSource, Log } from './schemas.ts'

// `clientId` lo inventa quien registra sin conexión: reenviar el mismo no duplica.
const NewLog = Log.extend({ clientId: z.uuid().optional() })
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

export function workRoutes(app: App, { db, dataDir }: Kit) {
  app.post('/api/works', async c => {
    const b = await body(
      c,
      z
        .object({ status: z.enum(STATUSES).default('planned') })
        .and(z.union([FromSource, z.object({ manual: Manual })])),
    )
    let wid: number
    if ('manual' in b) {
      const m = b.manual
      wid = lib.saveWork(db, U(c), { ...m, links: m.url ? [{ label: new URL(m.url).host, url: m.url }] : [] })
    } else {
      const known = lib.workBy(db, U(c), b.provider, b.externalId)
      wid = known ?? (await jobs.addFrom(db, U(c), b, ctxFor(db, U(c))))
    }
    lib.ensureEntry(db, U(c), wid, b.status)
    return c.json({ id: wid }, 201)
  })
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
            review: str(10000),
            reviewSpoiler: z.boolean(),
            hidden: z.boolean(),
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
    lib.updateWork(db, U(c), w, b)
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
    const other = lib.workBy(db, U(c), b.provider, b.externalId)
    if (other && other !== w) {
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
      lib.entryRow(db, U(c), id(c))
      return sendFile(c, await jobs.artFile(db, join(dataDir, 'covers'), id(c), art), 'private, max-age=2592000')
    })

  app.patch('/api/events/:id', async c =>
    c.json({ workId: lib.updateEvent(db, U(c), id(c), await body(c, Log.partial())) }),
  )
  app.delete('/api/events/:id', c => {
    const e = id(c)
    return c.json(
      db.tx(() => {
        const ev = db.get('select dedupe_key k,created_at t from events where id=? and user_id=?', e, U(c)),
          workId = lib.deleteEvent(db, U(c), e)
        // Deshacer quita de todos los diarios lo que uno mismo acaba de anotar. Después, o si lo anotó otra persona, solo lo propio.
        const undo = ev?.k?.startsWith(`together:${U(c)}:`) && Date.now() - Date.parse(ev.t) < 10 * 60_000
        if (c.req.query('together') === '1' && undo)
          for (const x of db.all('select id,user_id from events where dedupe_key=?', ev!.k))
            lib.deleteEvent(db, x.user_id, x.id)
        return { workId }
      }),
    )
  })
}

import { z } from 'zod'
import { readFileSync } from 'node:fs'
import * as lib from '../library/index.ts'
import * as cap from '../library/capture.ts'
import { savePages } from '../library/pages.ts'
import * as jobs from '../sources/jobs.ts'
import { ctxFor } from '../sources/providers.ts'
import { AppError } from '../core/errors.ts'

import { type Kit, U, body, id, num, httpUrl, type App } from './http.ts'
import { FromSource, Capture } from './schemas.ts'

/** La extensión se instala a mano: así sabe que hay otra más nueva. Llevan el mismo número. */
const VERSION: string = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const validRange = [
  (c: { number?: number | null; numberFrom?: number | null }) =>
    c.numberFrom == null || (c.number != null && c.numberFrom <= c.number && c.number - c.numberFrom < 3000),
  'El tramo no es válido',
] as const
const Episode = z.object({ season: num.int().nullish(), number: num })
export function captureRoutes(app: App, { db }: Kit) {
  app.post('/api/captures', async c => {
    const b = await body(c, Capture.refine(...validRange))
    return c.json(cap.capture(db, U(c), { ...b, source: b.source ?? 'api' }))
  })
  app.post('/api/captures/check', async c =>
    c.json({
      ...cap.check(db, U(c), await body(c, Capture.extend({ episodes: z.array(Episode).max(3000).optional() }))),
      extension: VERSION,
    }),
  )
  app.post('/api/captures/pages', async c => {
    const b = await body(
      c,
      Capture.pick({ kind: true, title: true, platform: true, season: true }).extend({
        url: httpUrl,
        episodes: z
          .array(Episode.extend({ url: httpUrl }))
          .min(1)
          .max(3000),
      }),
    )
    return c.json({ saved: savePages(db, U(c), b) })
  })
  app.get('/api/captures', c => c.json(cap.pending(db, U(c))))
  app.post('/api/captures/:id/resolve', async c => {
    const cid = id(c),
      b = await body(
        c,
        z.union([z.object({ workId: z.number().int().positive() }), FromSource, z.object({ create: z.literal(true) })]),
      )
    let w: number
    if ('workId' in b) w = b.workId
    else if ('create' in b) {
      const p = db.get('select payload from captures where id=? and user_id=?', cid, U(c))
      if (!p) throw new AppError(404, 'Ese registro ya se resolvió')
      const x = JSON.parse(p.payload)
      w = lib.saveWork(db, U(c), {
        kind: x.kind,
        title: x.title,
        creator: x.creator,
        year: x.year,
        coverUrl: x.coverUrl,
      })
    } else w = lib.workBy(db, U(c), b.provider, b.externalId) ?? (await jobs.addFrom(db, U(c), b, ctxFor(db, U(c))))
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
}

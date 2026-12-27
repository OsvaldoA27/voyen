import type { Context } from 'hono'

import * as lib from '../library/index.ts'
import { MAX_BULK } from '../library/bulk.ts'
import { stats } from '../library/stats.ts'
import { groups } from '../library/groups.ts'
import { SEARCHABLE, ctxFor, searchAll } from '../sources/providers.ts'
import { type Env, type Kit, U, type App } from './http.ts'
import { facets } from '../library/facets.ts'

export function libraryRoutes(app: App, { db }: Kit) {
  app.get('/api/home', c => c.json(lib.home(db, U(c))))
  app.get('/api/search', async c => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 300),
      kind = c.req.query('kind')
    if (q.length < 2) return c.json({ library: [], items: [], failed: [] })
    const isUrl = /^https?:\/\//.test(q),
      kinds = isUrl ? ['video'] : kind ? [kind] : SEARCHABLE.filter(k => k !== 'video')
    const r = await searchAll(
      q,
      kinds.filter(k => SEARCHABLE.includes(k) || k === 'comic' || k === 'audiobook'),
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
  const filter = (c: Context<Env>): lib.Filter => {
    const { kind, status, q, tag, platform, favorite, unrated, sort } = c.req.query()
    return { kind, status, q, tag, platform, favorite: favorite === '1', unrated: unrated === '1', sort }
  }
  app.get('/api/library', c => {
    const q = c.req.query(),
      n = (v: string | undefined, d: number, max: number) => Math.min(max, Math.max(0, Math.trunc(Number(v ?? d)) || 0))
    return c.json(
      lib.library(db, U(c), { ...filter(c), limit: n(q.limit, 60, 200) || 60, offset: n(q.offset, 0, 1e6) }),
    )
  })
  app.get('/api/unrated', c =>
    c.json(lib.nextUnrated(db, U(c), (c.req.query('skip') ?? '').split(',').slice(0, 500).map(Number))),
  )
  app.get('/api/library/ids', c => c.json(lib.libraryIds(db, U(c), filter(c), MAX_BULK)))
  app.get('/api/groups', c => c.json(groups(db, U(c), c.req.query('by') === 'saga' ? 'saga' : 'platform')))
  app.get('/api/facets', c => c.json(facets(db, U(c))))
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
}

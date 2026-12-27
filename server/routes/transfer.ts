import type { Context } from 'hono'
import { z } from 'zod'
import { join } from 'node:path'
import { now } from '../core/db.ts'
import { addListens, previewListens } from '../library/music.ts'
import { FIELDS } from '../transfer/sheet.ts'
import * as imp from '../transfer/importers.ts'
import * as jobs from '../sources/jobs.ts'
import { jellyfinHistory } from '../links/media.ts'
import { exportAll, exportCsv, restoreAll } from '../transfer/portability.ts'
import { BUILTIN } from '../library/kinds.ts'
import { AppError } from '../core/errors.ts'
import { type Kit, U, admin, adult, body, owner, str, type App } from './http.ts'

export function transferRoutes(app: App, { db, dataDir }: Kit) {
  const Import = z.object({
    format: z.enum(imp.FORMATS),
    text: z.string().min(1),
    dateOrder: z.enum(['dmy', 'mdy']).optional(),
    map: z.partialRecord(z.enum(FIELDS), z.string().max(200)).optional(),
    kind: z.enum(BUILTIN.map(k => k.slug)).optional(),
  })
  app.post('/api/import/preview', adult, async c => {
    const b = await body(c, Import),
      r = imp.parseImport(b.format, b.text, b)
    return c.json({
      ...imp.previewImport(db, U(c), r.rows),
      music: r.listens?.length ? previewListens(db, U(c), r.listens) : null,
      skipped: r.skipped,
      dateOrder: r.dateOrder ?? null,
      ambiguous: !!r.ambiguous,
      sheet: r.sheet ?? null,
    })
  })
  app.post('/api/import/run', adult, async c => {
    const b = await body(c, Import),
      p = imp.parseImport(b.format, b.text, b)
    return c.json(
      db.tx(() => {
        const { created, ...r } = imp.runImport(db, U(c), p.rows)
        return { ...r, listens: p.listens?.length ? addListens(db, U(c), p.listens, b.format).added : 0 }
      }),
    )
  })
  app.post('/api/import/jellyfin', admin, async c => {
    const b = await body(
      c,
      z.object({
        server: z.url({ protocol: /^https?$/ }).max(300),
        key: z.string().regex(/^[\w-]{16,128}$/, 'Clave no válida'),
        user: str(80).min(1),
      }),
    )
    return c.json({ text: JSON.stringify(await jellyfinHistory(b.server, b.key, b.user)) })
  })
  app.get('/api/link-job', c => c.json({ job: jobs.jobOf(U(c)), unlinked: jobs.unlinked(db, U(c)).length }))
  app.post('/api/link-job', owner, c => {
    void jobs.linkAll(db, U(c))
    return c.json({ ok: true }, 202)
  })

  const file = (c: Context, data: string, type: string, name: string) =>
    c.body(data, 200, { 'content-type': type, 'content-disposition': `attachment; filename="${name}"` })
  app.get('/api/export.json', adult, c =>
    file(c, JSON.stringify(exportAll(db, U(c)), null, 1), 'application/json', `voyen-${now().slice(0, 10)}.json`),
  )
  app.get('/api/export.csv', adult, c =>
    file(c, exportCsv(db, U(c)), 'text/csv; charset=utf-8', `voyen-${now().slice(0, 10)}.csv`),
  )
  app.post('/api/restore', adult, async c => {
    const d = await c.req.json().catch(() => {
      throw new AppError(400, 'El archivo no es JSON válido')
    })
    jobs.backup(db, join(dataDir, 'backups', 'antes-de-restaurar'), 3, true)
    return c.json(restoreAll(db, U(c), d))
  })
}

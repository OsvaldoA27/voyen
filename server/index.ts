import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { openDb } from './core/db.ts'
import { createApp } from './app.ts'
import { applyConfig, config } from './core/config.ts'
import { backup, complete, refreshStale } from './sources/jobs.ts'
import { syncAll } from './links/index.ts'
import { dailyNotices } from './library/notices.ts'
import { page } from './routes/page.ts'

// Los datos son personales: solo los lee quien ejecuta Voyen.
process.umask(0o077)
const dataDir = process.env.DATA_DIR ?? 'data',
  port = Number(process.env.PORT ?? 4747)
const db = openDb(join(dataDir, 'voyen.db'))
applyConfig(db)
const app = createApp(db, {
  dataDir,
  ip: c =>
    (config(db).trustProxy && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) ||
    getConnInfo(c).remote.address ||
    'local',
})

if (existsSync('dist/index.html')) {
  app.use('/assets/*', async (c, next) => {
    await next()
    if (c.res.ok) c.header('cache-control', 'public, max-age=31536000, immutable')
  })
  const html = (c: Context) => {
    const u = new URL(c.req.url)
    // Detrás de un proxy con HTTPS la dirección pública no es la que ve Node.
    if (c.req.header('x-forwarded-proto') === 'https') u.protocol = 'https:'
    return c.html(page(db, readFileSync('dist/index.html', 'utf8'), u))
  }
  // La portada va antes que los archivos: si no, saldría el index.html tal cual, sin su dirección completa.
  app.get('/', html)
  app.use(serveStatic({ root: 'dist' }))
  app.get('*', html)
}
const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '127.0.0.1' }, i =>
  console.log(`Voyen en http://localhost:${i.port}`),
)

const tick = async () => {
  try {
    backup(db, join(dataDir, 'backups'))
    await complete(db)
    await refreshStale(db)
  } catch (e) {
    console.error('Tarea diaria:', e)
  }
}
if (process.env.NO_JOBS !== '1') {
  setTimeout(tick, 60_000).unref()
  setInterval(tick, 6 * 3600e3).unref()
  setInterval(() => void dailyNotices(db), 15 * 60e3).unref()
  setTimeout(() => void syncAll(db, dataDir), 30_000).unref()
  setInterval(() => void syncAll(db, dataDir), 15 * 60e3).unref()
}
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.on(s, () => {
    server.close()
    db.close()
    process.exit(0)
  })

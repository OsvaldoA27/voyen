import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { join } from 'node:path'
import { openDb } from './core/db.ts'
import { createApp, createPublicApp } from './app.ts'
import { applyConfig, config } from './core/config.ts'
import { backup, complete, refreshStale } from './sources/jobs.ts'
import { syncAll } from './links/index.ts'
import { dailyNotices } from './library/notices.ts'
import { refreshFollows } from './social/follow.ts'
import { webRoutes } from './routes/web.ts'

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

webRoutes(app, db)
const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '127.0.0.1' }, i =>
  console.log(`Voyen en http://localhost:${i.port}`),
)
// Un segundo puerto, opcional, que solo sabe enseñar lo que se comparte. Es el que conviene abrir a internet.
const publicPort = Number(process.env.PUBLIC_PORT) || 0
let open: typeof server | undefined
if (publicPort) {
  const shared = createPublicApp(db, { dataDir })
  webRoutes(shared, db)
  open = serve({ fetch: shared.fetch, port: publicPort, hostname: process.env.HOST ?? '127.0.0.1' }, i =>
    console.log(`Solo lo compartido en http://localhost:${i.port}`),
  )
}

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
  setInterval(() => void refreshFollows(db), 20 * 60e3).unref()
}
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.on(s, () => {
    server.close()
    open?.close()
    db.close()
    process.exit(0)
  })

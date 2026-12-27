import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { join } from 'node:path'
import { openDb } from './core/db.ts'
import { createApp, createPublicApp } from './app.ts'
import { createCloud } from './cloud/cloud.ts'
import { applyConfig, config } from './core/config.ts'
import { identity } from './core/net.ts'
import { webRoutes } from './routes/web.ts'
import { schedule } from './schedule.ts'

// Los datos son personales: solo los lee quien ejecuta Voyen.
process.umask(0o077)
const dataDir = process.env.DATA_DIR ?? 'data',
  port = Number(process.env.PORT ?? 4747),
  hostname = process.env.HOST ?? '127.0.0.1',
  jobs = process.env.NO_JOBS !== '1',
  closers: (() => void)[] = []
const listen = (fetch: (req: Request, env: any) => Response | Promise<Response>, port: number, what: string) => {
  const s = serve({ fetch, port, hostname }, i => console.log(`${what} en http://localhost:${i.port}`))
  closers.unshift(() => s.close())
}
const ipOf = (proxied: () => boolean) => (c: Context) =>
  (proxied() && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || getConnInfo(c).remote.address || 'local'

if (process.env.CLOUD_HOST) {
  const cloud = createCloud({
    root: dataDir,
    host: process.env.CLOUD_HOST,
    ip: ipOf(() => process.env.TRUST_PROXY === '1'),
    max: Number(process.env.CLOUD_MAX) || undefined,
    quotaMb: Number(process.env.CLOUD_QUOTA_MB) || undefined,
  })
  identity.contact = process.env.CONTACT ?? ''
  // Algo a medias en una cuenta que se acaba de cerrar no debe tirar a las demás.
  process.on('unhandledRejection', e => console.error('Tarea suelta:', e))
  closers.push(cloud.close)
  listen(cloud.fetch, port, `Nube de Voyen para ${process.env.CLOUD_HOST}`)
  if (jobs) schedule(cloud.places)
} else {
  const db = openDb(join(dataDir, 'voyen.db'))
  applyConfig(db)
  closers.push(() => db.close())
  const app = createApp(db, { dataDir, ip: ipOf(() => config(db).trustProxy) })
  webRoutes(app, db)
  listen(app.fetch, port, 'Voyen')
  // Un segundo puerto, opcional, que solo sabe enseñar lo que se comparte. Es el que conviene abrir a internet.
  if (Number(process.env.PUBLIC_PORT)) {
    const shared = createPublicApp(db, { dataDir })
    webRoutes(shared, db)
    listen(shared.fetch, Number(process.env.PUBLIC_PORT), 'Solo lo compartido')
  }
  if (jobs) schedule(() => [{ db, dataDir }])
}
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.on(s, () => {
    for (const close of closers) close()
    process.exit(0)
  })

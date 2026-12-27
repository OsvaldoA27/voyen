import { serveStatic } from '@hono/node-server/serve-static'
import type { Context } from 'hono'
import { existsSync, readFileSync } from 'node:fs'
import type { DB } from '../core/db.ts'
import { type App, urlOf } from './http.ts'
import { page } from './page.ts'

/** La interfaz ya compilada. En desarrollo la sirve Vite y aquí no hay nada. */
export function webRoutes(app: App, db: DB) {
  if (!existsSync('dist/index.html')) return
  app.use('/assets/*', async (c, next) => {
    await next()
    if (c.res.ok) c.header('cache-control', 'public, max-age=31536000, immutable')
  })
  const html = (c: Context) => c.html(page(db, readFileSync('dist/index.html', 'utf8'), urlOf(c)))
  // La portada va antes que los archivos: si no, saldría el index.html tal cual, sin su dirección completa.
  app.get('/', html)
  app.use(serveStatic({ root: 'dist' }))
  app.get('*', html)
}

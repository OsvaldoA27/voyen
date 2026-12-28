import { z } from 'zod'
import * as auth from '../core/auth.ts'
import { AppError } from '../core/errors.ts'
import { type App, type Kit, U, admin, body } from './http.ts'

/** Con el espacio lleno se puede leer, borrar, descargar y cerrar la cuenta, pero no guardar más. */
export const quota = (app: App, cloud: NonNullable<Kit['cloud']>) =>
  app.use('/api/*', async (c, next) => {
    if (
      ['POST', 'PUT', 'PATCH'].includes(c.req.method) &&
      !/^\/api\/(setup|login|logout|cloud\/|profiles\/(enter|leave))/.test(c.req.path) &&
      cloud.full()
    )
      throw new AppError(422, 'Llegaste al límite de espacio de esta cuenta. Borra algo o descarga tus datos')
    await next()
  })

/** Cerrar la cuenta borra todo en el momento, con sus respaldos. */
export const closeRoute = (app: App, { db, cloud }: Kit) =>
  app.post('/api/cloud/close', admin, async c => {
    const { password } = await body(c, z.object({ password: z.string().max(200) }))
    await auth.confirm(db, U(c), password)
    cloud!.close()
    return c.json({ ok: true })
  })

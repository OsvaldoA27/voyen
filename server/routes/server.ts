import { z } from 'zod'
import { saveConfig } from '../core/config.ts'
import { assign, mediaUsers } from '../links/media.ts'
import { BUILTIN } from '../library/kinds.ts'
import { AppError } from '../core/errors.ts'
import { norm } from '../core/text.ts'
import { type Kit, admin, adult, body, httpUrl, num, str, type App } from './http.ts'

/** Lo de la instalación entera. */
export function serverRoutes(app: App, { db, cloud }: Kit) {
  app.patch('/api/server', admin, async c => {
    // En la nube lo decide quien la opera: valen para todas las cuentas.
    if (cloud) throw new AppError(403, 'Esto lo decide quien opera el servidor')
    saveConfig(
      db,
      await body(
        c,
        z
          .object({
            contact: str(120),
            sourceUrl: httpUrl.or(z.literal('')),
            publicUrl: httpUrl.or(z.literal('')),
            trustProxy: z.boolean(),
          })
          .partial(),
      ),
    )
    return c.json({ ok: true })
  })
  app.get('/api/media-users', admin, c => c.json(mediaUsers(db)))
  app.put('/api/media-users', admin, async c => {
    const b = await body(
      c,
      z.object({ source: z.enum(['plex', 'jellyfin']), name: str(80).min(1), profile: num.int().nullable() }),
    )
    if (b.profile && !db.get('select 1 from users where id=?', b.profile))
      throw new AppError(404, 'Ese perfil ya no existe')
    assign(db, b)
    return c.json({ ok: true })
  })
  app.post('/api/kinds', adult, async c => {
    const b = await body(
        c,
        z.object({
          label: str(30).min(2),
          plural: str(30).min(2),
          unit: str(20),
          mode: z.enum(['once', 'count', 'time']),
          minutes: z.number().min(1).max(1000),
        }),
      ),
      slug = `x-${norm(b.label).replace(/ /g, '-')}`
    if (BUILTIN.some(k => k.slug === slug) || db.get('select 1 from kinds where slug=?', slug))
      throw new AppError(409, 'Ese tipo ya existe')
    db.run('insert into kinds values(?,?,?,?,?,?)', slug, b.label, b.plural, b.unit, b.mode, b.minutes)
    return c.json({ slug }, 201)
  })
  app.delete('/api/kinds/:slug', adult, c => {
    const s = c.req.param('slug')!
    if (db.get('select 1 from works where kind=?', s))
      throw new AppError(409, 'Hay obras de este tipo. Muévelas o bórralas primero')
    db.run('delete from kinds where slug=?', s)
    return c.json({ ok: true })
  })
}

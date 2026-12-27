import { z } from 'zod'
import * as auth from '../core/auth.ts'
import * as cap from '../library/capture.ts'
import { mcp } from '../assistant/mcp.ts'
import { route } from '../links/media.ts'
import { calendar } from '../library/notices.ts'
import { AppError } from '../core/errors.ts'
import { type Kit, type App } from './http.ts'
import { Capture } from './schemas.ts'

/** Lo que llama otro programa: trae su propia llave, no la sesión. */
export function hookRoutes(app: App, { db }: Kit) {
  app.post('/api/hooks/:source', async c => {
    const uid = auth.userByToken(db, c.req.query('token') ?? '')
    if (!uid) throw new AppError(401, 'Token no válido')
    const src = c.req.param('source')
    let data: any
    try {
      data = src === 'plex' ? JSON.parse(String((await c.req.parseBody()).payload)) : JSON.parse(await c.req.text())
    } catch {
      throw new AppError(400, 'Contenido no válido')
    }
    const x = src === 'plex' ? cap.fromPlex(data) : src === 'jellyfin' ? cap.fromJellyfin(data) : null
    if (src !== 'plex' && src !== 'jellyfin') throw new AppError(404, 'No existe')
    if (!x) return c.json({ status: 'skipped' })
    const ok = Capture.extend({ source: z.string() }).safeParse(x)
    if (!ok.success) throw new AppError(422, 'Contenido incompleto')
    const who = route(db, uid, src, data)
    return c.json(who ? cap.capture(db, who, ok.data) : { status: 'ignored' })
  })

  // Las apps de calendario no mandan cabeceras: la dirección es la llave y solo deja leer los estrenos.
  app.get('/api/calendar/:file', c => {
    const k = /^([a-f0-9]{48})\.ics$/.exec(c.req.param('file'))?.[1],
      u = k && db.get("select id from users where json_extract(settings,'$.calendarKey')=?", k)
    if (!u) throw new AppError(404, 'No existe')
    return c.body(calendar(db, u.id), 200, { 'content-type': 'text/calendar; charset=utf-8' })
  })

  app.all('/api/mcp', c => {
    if (c.req.method !== 'POST') return c.body(null, 405, { allow: 'POST' })
    // Una página ajena abierta en el navegador no debe poder hablar con un Voyen local.
    const origin = c.req.header('origin')
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== c.req.header('host')))
      throw new AppError(403, 'Origen no permitido')
    const a = auth.accessOf(db, /^Bearer (.+)$/i.exec(c.req.header('authorization') ?? '')?.[1] ?? '')
    if (!a || a.scope === 'app')
      return c.json({ error: 'Usa un acceso para asistentes, creado en Ajustes' }, 401, {
        'www-authenticate': 'Bearer',
      })
    return mcp(c, db, a)
  })
}

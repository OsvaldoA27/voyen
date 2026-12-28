import { join } from 'node:path'
import { z } from 'zod'
import * as auth from '../core/auth.ts'
import { AppError } from '../core/errors.ts'
import { type App, type Kit, U, adult, body, id, owner } from './http.ts'
import { fromListen } from '../links/listenbrainz.ts'
import { addLink, links, removeLink, syncLink } from '../links/index.ts'
import * as M from '../library/music.ts'
import { sendFile } from './files.ts'

/**
 * Lo mismo que entiende ListenBrainz, para que cualquier app que sepa enviarle a él pueda enviarle a Voyen:
 * se cambia la dirección y se pega un acceso. Va antes de la sesión porque usa su propia cabecera.
 */
export function scrobbleRoutes(app: App, { db }: Kit) {
  const who = (h?: string) => {
    const uid = auth.userByToken(db, /^(?:Token|Bearer) (.+)$/i.exec(h ?? '')?.[1] ?? '')
    if (!uid) throw new AppError(401, 'Acceso no válido')
    return uid
  }
  app.get('/api/listenbrainz/1/validate-token', c => {
    const uid = auth.userByToken(
      db,
      /^Token (.+)$/i.exec(c.req.header('authorization') ?? '')?.[1] ?? c.req.query('token') ?? '',
    )
    return uid
      ? c.json({
          code: 200,
          message: 'Token valid.',
          valid: true,
          user_name: db.get('select name from users where id=?', uid)!.name,
        })
      : c.json({ code: 200, message: 'Token invalid.', valid: false })
  })
  app.post('/api/listenbrainz/1/submit-listens', async c => {
    const uid = who(c.req.header('authorization')),
      b = await body(
        c,
        z.object({
          listen_type: z.enum(['single', 'playing_now', 'import']),
          payload: z.array(z.looseObject({})).min(1).max(1000),
        }),
      ),
      l = b.payload.map(fromListen).filter(x => x !== null)
    if (!l.length) throw new AppError(400, 'Faltan el artista y la canción')
    if (b.listen_type === 'playing_now') M.setPlaying(db, uid, l[0])
    else if (M.addListens(db, uid, l, 'app').skipped === l.length) throw new AppError(400, 'Fecha no válida')
    return c.json({ status: 'ok' })
  })
}

const Period = z.string().regex(/^(|7|30|365|\d{4})$/)
export function musicRoutes(app: App, { db, dataDir }: Kit) {
  app.get('/api/music', c => {
    const p = Period.safeParse(c.req.query('period') ?? '')
    if (!p.success) throw new AppError(422, 'Periodo no válido')
    const r = M.music(db, U(c), { period: p.data, artist: c.req.query('artist')?.slice(0, 300) || undefined }),
      missing = r.topAlbums.filter(a => a.looking).map(a => a.id)
    if (missing.length && process.env.NO_JOBS !== '1') void M.findCovers(db, missing)
    return c.json(r)
  })
  app.get('/api/music/listens', c =>
    c.json(
      M.recent(db, U(c), {
        before: c.req.query('before') || undefined,
        artist: c.req.query('artist')?.slice(0, 300) || undefined,
      }),
    ),
  )
  app.delete('/api/music/listens/:id', owner, c => {
    if (!M.removeListen(db, U(c), id(c), c.req.query('all') === '1')) throw new AppError(404, 'No existe')
    return c.json({ ok: true })
  })
  app.delete('/api/music', adult, c => {
    M.clearMusic(db, U(c))
    return c.json({ ok: true })
  })
  app.get('/api/albums/:id/cover', async c =>
    sendFile(c, await M.albumArt(db, join(dataDir, 'covers'), U(c), id(c)), 'private, max-age=2592000'),
  )
}
export function linkRoutes(app: App, { db, dataDir }: Kit) {
  app.get('/api/links', adult, c => c.json(links(db, U(c))))
  app.post('/api/links', adult, async c => {
    const b = await body(c, z.object({ kind: z.string().max(40), config: z.unknown() }))
    return c.json({ id: await addLink(db, dataDir, U(c), b.kind, b.config, c.get('role') === 'admin') }, 201)
  })
  app.post('/api/links/:id/sync', adult, c => {
    if (!links(db, U(c)).some(l => l.id === id(c))) throw new AppError(404, 'No existe')
    void syncLink(db, dataDir, id(c))
    return c.json({ ok: true }, 202)
  })
  app.delete('/api/links/:id', adult, c => {
    removeLink(db, U(c), id(c))
    return c.json({ ok: true })
  })
}

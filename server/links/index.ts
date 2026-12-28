import { join } from 'node:path'
import { z } from 'zod'
import { type DB, now, perDb } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { hosted, patient } from '../core/net.ts'
import { audiobookshelf } from './audiobookshelf.ts'
import { komga } from './komga.ts'
import { keepCover, linkAll } from '../sources/jobs.ts'
import { gpodder } from './gpodder.ts'
import { jellyfin } from './jellyfin.ts'
import { kodi } from './kodi.ts'
import { lastfm } from './lastfm.ts'
import { listenbrainz } from './listenbrainz.ts'
import { steam } from './steam.ts'
import { stremio } from './stremio.ts'

/**
 * Una cuenta o un servidor que Voyen lee cada cierto tiempo. Cada servicio es un archivo en `links/`:
 * qué datos pide, cómo se comprueban y cómo se trae lo nuevo. Lo demás es igual para todos.
 */
export type Service<C = any> = {
  /** Los datos que pide. Lo que está en `secret` nunca vuelve a salir del servidor. */
  config: z.ZodType<C>
  secret?: string[]
  /** Va a una dirección que escribe la persona, casi siempre de su red local: solo quien administra. */
  local?: boolean
  /** Da poco más que el título: lo demás se busca en las fuentes de siempre. Los de la red local, siempre. */
  enrich?: boolean
  /** Cambia lo que se escribió por lo que se guarda: una contraseña por una sesión. */
  open?: (c: C) => Promise<C>
  /** Cierra en el servicio lo que abrió `open`. */
  close?: (c: C) => Promise<void>
  /** Comprueba los datos y devuelve cómo llamarla en la lista. */
  check: (c: C) => Promise<string>
  /** La portada de una obra por su número en ese servidor. Se usa si ninguna fuente la tiene. */
  cover?: (c: C, externalId: string) => Promise<Uint8Array>
  /** Trae lo nuevo. Guarda el avance con `save` para no repetir trabajo si se corta; falla si ya quitaron la conexión. */
  sync: (o: { db: DB; user: number; config: C; cursor: string; save: (cursor: string) => void }) => Promise<void>
}
export const SERVICES: Record<string, Service> = {
  listenbrainz,
  lastfm,
  audiobookshelf,
  komga,
  kodi,
  gpodder,
  jellyfin,
  steam,
  stremio,
}

export type LinkInfo = {
  id: number
  kind: string
  name: string
  syncedAt: string | null
  error: string | null
  running: boolean
}
const running = perDb(() => new Set<number>())
export const links = (db: DB, userId: number): LinkInfo[] =>
  db.all('select id,kind,name,synced_at syncedAt,error from links where user_id=? order by id', userId).map(r => ({
    ...(r as Omit<LinkInfo, 'running'>),
    running: running(db).has(r.id),
  }))

export async function addLink(db: DB, dir: string, userId: number, kind: string, raw: unknown, isAdmin: boolean) {
  const s = Object.hasOwn(SERVICES, kind) ? SERVICES[kind] : null
  if (!s) throw new AppError(404, 'No existe')
  if (s.local && hosted()) throw new AppError(422, 'Ese servicio vive en tu red y la nube no la alcanza')
  if (s.local && !isAdmin) throw new AppError(403, 'Solo quien administra puede hacer esto')
  const r = s.config.safeParse(raw)
  if (!r.success) throw new AppError(422, `${r.error.issues[0].path.join('.')}: ${r.error.issues[0].message}`)
  const config = s.open ? await s.open(r.data) : r.data,
    // Si algo falla después de abrir sesión en el servicio, no se deja abierta.
    undo = (e: unknown) => {
      s.close?.(config).catch(() => {})
      throw e
    },
    name = await s.check(config).catch(undo)
  if (db.get('select 1 from links where user_id=? and kind=? and name=?', userId, kind, name))
    undo(new AppError(409, 'Esa conexión ya existe'))
  if (db.get('select count(*) n from links where user_id=?', userId)!.n >= 20)
    undo(new AppError(409, 'Ya hay 20 conexiones'))
  const { lastInsertRowid } = db.run(
    'insert into links(user_id,kind,name,config,created_at) values(?,?,?,?,?)',
    userId,
    kind,
    name,
    JSON.stringify(config),
    now(),
  )
  void syncLink(db, dir, Number(lastInsertRowid))
  return Number(lastInsertRowid)
}
/** Al cambiar de papel: quien deja de administrar pierde los servidores de la red, y un perfil infantil, todo. */
export function trimLinks(db: DB, userId: number, role: string) {
  for (const l of db.all('select id,kind from links where user_id=?', userId))
    if (role === 'child' || (role !== 'admin' && SERVICES[l.kind].local)) removeLink(db, userId, l.id)
}
export function removeLink(db: DB, userId: number, id: number) {
  const l = db.get('select kind,config from links where id=? and user_id=?', id, userId)
  db.run('delete from links where id=? and user_id=?', id, userId)
  // Aunque el servicio no conteste, aquí ya se quitó.
  if (l) SERVICES[l.kind].close?.(JSON.parse(l.config)).catch(() => {})
}
/** Al cerrar una cuenta de la nube: no se dejan sesiones abiertas en otros servicios. */
export const closeLinks = (db: DB) => {
  for (const l of db.all('select id,user_id from links')) removeLink(db, l.user_id, l.id)
}

export async function syncLink(db: DB, dir: string, id: number) {
  const l = db.get('select * from links where id=?', id)
  if (!l || running(db).has(id)) return
  running(db).add(id)
  const s = SERVICES[l.kind],
    config = JSON.parse(l.config),
    start = now()
  let error: string | null = null
  try {
    // Pudo dejar de administrar después de conectarla.
    if (s.local && db.get('select role from users where id=?', l.user_id)?.role !== 'admin')
      throw new AppError(403, 'Solo quien administra puede hacer esto')
    await patient.run(true, () =>
      s.sync({
        db,
        user: l.user_id,
        config,
        cursor: l.cursor,
        save: c => {
          // Se pudo quitar a medio camino: no se sigue escribiendo.
          if (!db.run('update links set cursor=? where id=?', c, id).changes)
            throw new AppError(404, 'Conexión quitada')
        },
      }),
    )
    if (s.cover)
      for (const w of db.all(
        `select w.id, x.external_id x from works w join external_ids x on x.work_id=w.id
        where w.user_id=? and x.provider=? and w.cover_url is null and w.cover_file is null`,
        l.user_id,
        l.kind,
      ))
        await s
          .cover(config, w.x)
          .then(b => keepCover(db, join(dir, 'covers'), w.id, b))
          .catch(() => {}) // Sin portada se ve el icono del tipo.
  } catch (e) {
    error = e instanceof AppError ? e.message : 'No se pudo leer'
    if (!(e instanceof AppError)) console.error(`Conexión ${l.kind}:`, e)
  }
  db.run('update links set synced_at=?, error=? where id=?', now(), error, id)
  running(db).delete(id)
  // Estos servidores dan poco más que el título: sinopsis, año y demás se buscan en las fuentes de siempre.
  // Solo lo recién llegado: insistir cada 15 minutos con lo que no se encuentra molesta a las fuentes.
  if ((s.local || s.enrich) && process.env.NO_JOBS !== '1') void linkAll(db, l.user_id, start)
}
const all = perDb((): { now: Promise<void> | null } => ({ now: null }))
/** Una tras otra: son tareas de fondo y no deben competir con lo que hay en pantalla. */
export function syncAll(db: DB, dir: string) {
  const a = all(db)
  return (a.now ??= (async () => {
    for (const { id } of db.all('select id from links order by synced_at')) await syncLink(db, dir, id)
  })().finally(() => (a.now = null)))
}

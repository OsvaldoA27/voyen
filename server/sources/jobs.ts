import sharp from 'sharp'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type DB, now, perDb } from '../core/db.ts'
import { ensureEntry, saveWork, workBy, type Details } from '../library/works.ts'
import { resolveLabels, settle } from '../library/events.ts'
import { type Ctx } from './providers/common.ts'
import { PROVIDERS, ctxFor, providerFor } from './providers.ts'
import { AppError } from '../core/errors.ts'
import { patient, safeGet } from '../core/net.ts'
import { norm } from '../core/text.ts'
import type { Status } from '../library/kinds.ts'
import { z } from 'zod'

export const fetchDetails = async (provider: string, id: string, kind: string, c: Ctx): Promise<Details> => {
  const p = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : null
  if (!p || !p.kinds.includes(kind)) throw new AppError(422, 'Fuente no válida para este tipo')
  return p.details(id, kind, c)
}

/** Aplica datos de una fuente a una ficha y recalcula su estado. */
export function applyDetails(db: DB, workId: number, d: Details) {
  db.tx(() => {
    // Pudo borrarse mientras respondía la fuente.
    const w = db.get('select w.user_id,e.status from works w join entries e on e.work_id=w.id where w.id=?', workId)
    if (!w) return
    saveWork(db, w.user_id, d, workId)
    resolveLabels(db, workId)
    // Marcada como vista sin registros: los datos nuevos no la contradicen.
    const bare = w.status === 'done' && !db.get('select 1 from events where work_id=?', workId)
    if (['active', 'done'].includes(w.status) && !bare) settle(db, w.user_id, workId, false)
  })
}
export async function refreshWork(db: DB, workId: number, c: Ctx) {
  const w = db.get('select kind from works where id=?', workId)
  const src = db
    .all('select provider,external_id from external_ids where work_id=?', workId)
    .filter(x => Object.hasOwn(PROVIDERS, x.provider) && (x.provider !== 'tmdb' || c.tmdbKey))
  // Si hay clave de TMDB se prefiere; si no, la primera fuente propia.
  const x = src.find(s => s.provider === 'tmdb') ?? src[0]
  if (!w || !x) return false
  applyDetails(db, workId, await fetchDetails(x.provider, x.external_id, w.kind, c))
  return true
}

export type Pick = {
  provider: string
  externalId: string
  kind: string
  title?: string | null
  year?: number | null
  coverUrl?: string | null
}
/** Marca una ficha guardada sin los datos de su fuente. `complete` la retoma aunque el servidor se reinicie. */
const INCOMPLETE = '1970-01-01T00:00:00.000Z'
/**
 * Agrega una obra desde su fuente. Si la fuente no responde o pide esperar, se guarda con lo que ya mostró la búsqueda
 * y se completa después: agregar algo no debe fallar por un límite ajeno.
 */
export async function addFrom(db: DB, userId: number, p: Pick, c: Ctx) {
  try {
    return saveWork(db, userId, await fetchDetails(p.provider, p.externalId, p.kind, c))
  } catch (e) {
    if (!(e instanceof AppError && e.status === 502 && p.title)) throw e
    const id = saveWork(db, userId, { ...p, title: p.title })
    completeLater(db, id)
    return id
  }
}
export const completeLater = (db: DB, workId: number) => {
  db.run('update works set refreshed_at=? where id=?', INCOMPLETE, workId)
  void complete(db)
}
const completing = perDb((): { now: Promise<void> | null } => ({ now: null }))
/** Completa lo que se guardó a medias, de una en una. Lo que falle por la red se queda para la siguiente vuelta. */
export function complete(db: DB) {
  const c = completing(db)
  return (c.now ??= patient
    .run(true, async () => {
      const tried = new Set<number>()
      for (;;) {
        const w = db
          .all('select id,user_id from works where refreshed_at=? order by id', INCOMPLETE)
          .find(x => !tried.has(x.id))
        if (!w) return
        tried.add(w.id)
        try {
          // Sin una fuente que se pueda usar queda como una ficha hecha a mano.
          if (!(await refreshWork(db, w.id, ctxFor(db, w.user_id))))
            db.run('update works set refreshed_at=null where id=?', w.id)
        } catch (e) {
          if (e instanceof AppError && e.status !== 502) db.run('update works set refreshed_at=null where id=?', w.id)
        }
      }
    })
    .catch(() => {})
    .finally(() => (c.now = null)))
}

/** Una obra tal como viaja entre personas: lo justo para reconocerla y volver a pedir el resto a su fuente. */
export const Item = z.object({
  kind: z.string().trim().max(40),
  title: z.string().trim().min(1).max(500),
  originalTitle: z.string().trim().max(500).nullish(),
  year: z.number().int().min(0).max(3000).nullish(),
  creator: z.string().trim().max(300).nullish(),
  coverUrl: z
    .string()
    .max(2000)
    .regex(/^https?:\/\//i)
    .nullish()
    .catch(null),
  summary: z.string().max(3000).nullish().catch(null),
  runtime: z.number().min(0).max(1e6).nullish(),
  total: z.number().min(0).max(1e6).nullish(),
  ids: z
    .array(z.object({ provider: z.string().max(40), externalId: z.string().max(300) }))
    .max(12)
    .default([]),
})
export type Item = z.output<typeof Item>
export function itemOf(db: DB, workId: number): Item {
  const w = db.get('select * from works where id=?', workId)!
  return {
    kind: w.kind,
    title: w.title,
    originalTitle: w.original_title,
    year: w.year,
    creator: w.creator,
    coverUrl: /^https?:/i.test(w.cover_url ?? '') ? w.cover_url : null,
    summary: w.summary?.slice(0, 1500) ?? null,
    runtime: w.runtime,
    total: w.total,
    ids: db.all(
      'select provider,external_id externalId from external_ids where work_id=? and length(external_id)<=300 limit 12',
      workId,
    ) as any,
  }
}
/** La ficha de esta persona para esa obra: por identificador y, si no hay, por título, tipo y año. */
export function findItem(db: DB, userId: number, i: Known) {
  for (const x of i.ids) {
    const w = workBy(db, userId, x.provider, x.externalId)
    if (w) return w
  }
  const rows = db.all(
    'select distinct w.id,w.year from aliases a join works w on w.id=a.work_id where w.user_id=? and w.kind=? and a.norm=?',
    userId,
    i.kind,
    norm(i.title),
  )
  const near = rows.filter(r => !i.year || !r.year || Math.abs(i.year - r.year) <= 1)
  return near.length === 1 ? (near[0].id as number) : undefined
}
type Known = { kind: string; title: string; year?: number | null; ids: { provider: string; externalId: string }[] }
/** Agrega una obra que llegó de otra persona. No espera a la red: los datos completos llegan después. */
export function addItem(db: DB, userId: number, i: Item, status: Status = 'planned', by?: string) {
  const known = findItem(db, userId, i)
  if (known) return { id: known, added: false }
  const { ids, ...d } = i,
    id = db.tx(() => {
      const w = saveWork(db, userId, { ...d, also: ids })
      ensureEntry(db, userId, w, status)
      if (by) db.run('update entries set recommended_by=? where user_id=? and work_id=?', by, userId, w)
      return w
    })
  if (ids.some(x => Object.hasOwn(PROVIDERS, x.provider))) completeLater(db, id)
  return { id, added: true }
}

/** Renueva lo que sigue en emisión (cada 3 días) y los datos de TMDB antes de los 6 meses que permite su licencia. */
export const refreshStale = (db: DB, limit = 20) =>
  patient.run(true, async () => {
    const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString()
    const rows = db.all(
      `select w.id, w.user_id uid from works w join entries e on e.work_id=w.id where w.refreshed_at>'${INCOMPLETE}' and (
    (w.refreshed_at<? and w.ended is not 1 and w.kind in ('tv','anime','manga','novel','podcast') and e.status in ('active','planned')) or
    (w.refreshed_at<? and exists(select 1 from external_ids x where x.work_id=w.id and x.provider='tmdb')))
    order by w.refreshed_at limit ?`,
      ago(3),
      ago(150),
      limit,
    )
    for (const r of rows)
      await refreshWork(db, r.id, ctxFor(db, r.uid)).catch(() =>
        db.run('update works set refreshed_at=? where id=?', new Date(Date.now() - 2 * 864e5).toISOString(), r.id),
      )
    return rows.length
  })

// ---------- Completar fichas importadas ----------

export type Job = { running: boolean; done: number; total: number; matched: number }
const jobs = perDb(() => new Map<number, Job>())
export const jobOf = (db: DB, userId: number) => jobs(db).get(userId) ?? null
const LINKABLE = "('movie','tv','anime','manga','novel','book','audiobook','game')"
export const unlinked = (db: DB, userId: number, since = '') =>
  db.all(
    `select w.id,w.title,w.kind,w.year from works w join entries e on e.work_id=w.id where e.user_id=? and w.refreshed_at is null and w.kind in ${LINKABLE} and e.created_at>=? order by e.updated_at desc`,
    userId,
    since,
  )

/** Las mismas, para elegir a mano: primero las que más registros tienen. */
export const unlinkedList = (db: DB, userId: number) =>
  unlinked(db, userId)
    .map(w => ({
      id: w.id as number,
      title: w.title as string,
      kind: w.kind as string,
      events: db.get('select count(*) n from events where work_id=? and user_id=?', w.id, userId)!.n as number,
    }))
    .sort((a, b) => b.events - a.events)

/** Busca cada ficha sin fuente y solo la enlaza si hay una única coincidencia exacta. */
export const linkAll = (db: DB, userId: number, since?: string) =>
  patient.run(true, async () => {
    if (jobs(db).get(userId)?.running) return
    const list = unlinked(db, userId, since),
      job: Job = { running: true, done: 0, total: list.length, matched: 0 },
      c = ctxFor(db, userId)
    jobs(db).set(userId, job)
    try {
      for (const w of list) {
        try {
          const p = providerFor(w.kind, c)[0],
            n = norm(w.title)
          const hits = (await PROVIDERS[p].search(w.title, w.kind, c)).filter(
            x =>
              (norm(x.title) === n || (x.subtitle && norm(x.subtitle) === n)) &&
              (!w.year || !x.year || Math.abs(w.year - x.year) <= 1),
          )
          const exact = w.year ? hits.filter(h => h.year === w.year) : hits,
            hit = exact.length === 1 ? exact[0] : hits.length === 1 ? hits[0] : null
          if (hit && !workBy(db, userId, hit.provider, hit.externalId)) {
            const d = await fetchDetails(p, hit.externalId, w.kind, c)
            if (db.get('select 1 from works where id=? and refreshed_at is null', w.id)) {
              applyDetails(db, w.id, d)
              job.matched++
            }
          }
        } catch {
          /* una ficha que falla no detiene al resto */
        }
        job.done++
      }
    } finally {
      job.running = false
    }
  })

// ---------- Portadas ----------

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}
type Art = 'cover' | 'backdrop'
sharp.cache(false)
sharp.concurrency(1)
/**
 * Lo que dice el servidor sobre el tipo no basta: un SVG con nombre de PNG se dibujaría, y sus filtros pueden
 * tardar minutos. Se mira cómo empieza el archivo.
 */
export function isPicture(b: Uint8Array) {
  const h = Buffer.from(b.subarray(0, 12)).toString('latin1')
  return (
    h.startsWith('\xff\xd8\xff') ||
    h.startsWith('\x89PNG\r\n\x1a\n') ||
    /^GIF8[79]a/.test(h) ||
    (h.startsWith('RIFF') && h.slice(8) === 'WEBP') ||
    (h[0] === '\0' && /^ftyp(avif|avis|mif1)$/.test(h.slice(4)))
  )
}
// Convertir ocupa los mismos hilos que comprobar contraseñas y leer archivos: de dos en dos siempre queda lugar.
let busy = 0
const waiting: (() => void)[] = []
/** Las fuentes mandan originales de más de 1 MB. Se guardan al doble de lo que se ve en pantalla, y no más. */
export async function shrink(body: Uint8Array, art: Art) {
  if (!isPicture(body)) throw new AppError(422, 'Eso no es una imagen')
  if (busy < 2) busy++
  else await new Promise<void>(ok => waiting.push(ok))
  try {
    return await sharp(body, { limitInputPixels: 60e6 })
      .rotate()
      .resize({ width: art === 'cover' ? 480 : 1920, withoutEnlargement: true })
      .webp({ quality: art === 'cover' ? 80 : 72 })
      .timeout({ seconds: 10 })
      .toBuffer()
  } finally {
    // El turno pasa directo a quien espera; solo se libera si no hay nadie.
    const next = waiting.shift()
    if (next) next()
    else busy--
  }
}

/** Guarda una portada que ya se tiene en la mano, sin dirección de dónde volver a bajarla. */
export async function keepCover(db: DB, dir: string, workId: number, body: Uint8Array) {
  const small = await shrink(body, 'cover')
  if (!db.get('select 1 from works where id=?', workId)) return
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${workId}.webp`), small)
  db.run('update works set cover_file=? where id=?', `${workId}.webp`, workId)
}

const inflight = perDb(() => new Map<string, Promise<string | null>>())
/** Copia local de la portada o de la imagen ancha de una obra. Se descarga la primera vez que se pide. */
export function artFile(db: DB, dir: string, workId: number, art: Art): Promise<string | null> {
  const w = db.get(`select ${art}_url url,${art}_file file from works where id=?`, workId),
    old = w?.file && existsSync(join(dir, w.file)) ? join(dir, w.file as string) : null
  // Lo guardado por versiones anteriores se reduce una vez; `-o` marca lo que no se pudo convertir.
  if (old && (old.endsWith('.webp') || old.includes('-o.'))) return Promise.resolve(old)
  if (!old && !w?.url) return Promise.resolve(null)
  const key = `${art}:${workId}`,
    cur = inflight(db).get(key)
  if (cur) return cur
  const get = async () => {
    const { body, type } = old
      ? { body: readFileSync(old), type: '' }
      : await patient.run(true, () => safeGet(w!.url, { maxBytes: 8e6, accept: /^image\/(jpeg|png|webp|gif|avif)$/ }))
    if (!isPicture(body)) return null
    const small = await shrink(body, art).catch(() => null)
    // La obra o la cuenta entera pudieron borrarse mientras bajaba: no debe quedar nada escrito.
    if (!db.get('select 1 from works where id=?', workId)) return null
    mkdirSync(dir, { recursive: true })
    const ext = small ? '.webp' : `-o.${EXT[type] ?? old!.split('.').pop()}`,
      f = `${workId}${art === 'cover' ? '' : '-ancha'}${ext}`
    writeFileSync(join(dir, f), small ?? body)
    db.run(`update works set ${art}_file=? where id=?`, f, workId)
    if (old) rmSync(old, { force: true })
    return join(dir, f)
  }
  const p = get()
    .catch(() => null)
    .finally(() => inflight(db).delete(key))
  inflight(db).set(key, p)
  return p
}

// ---------- Respaldo ----------

/** `each` guarda una copia por vez y no una por día: la de seguridad no debe pisar a la anterior. */
export function backup(db: DB, dir: string, keep = 7, each = false) {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `voyen-${each ? now().replace(/[:.]/g, '-') : now().slice(0, 10)}.db`)
  // Primero se completa la copia nueva; la anterior del día solo se reemplaza al final.
  rmSync(`${file}.tmp`, { force: true })
  db.run('vacuum into ?', `${file}.tmp`)
  renameSync(`${file}.tmp`, file)
  for (const f of readdirSync(dir)
    .filter(f => /^voyen-\d{4}-\d\d-\d\d(T[\dZ-]+)?\.db$/.test(f))
    .sort()
    .slice(0, -keep))
    rmSync(join(dir, f))
  return file
}

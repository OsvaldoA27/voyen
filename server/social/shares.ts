import sharp from 'sharp'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import { type DB, type Row, now } from '../core/db.ts'
import { AppError, notFound } from '../core/errors.ts'
import { Item, artFile, itemOf } from '../sources/jobs.ts'
import { entryRow } from '../library/works.ts'
import { stats } from '../library/stats.ts'
import { norm } from '../core/text.ts'

export const ShareInput = z.object({
  kind: z.enum(['work', 'list', 'year']),
  ref: z.number().int().positive(),
  /** Mostrar mi nombre, mis calificaciones y una frase escrita para este enlace. */
  name: z.boolean().default(true),
  ratings: z.boolean().default(true),
  message: z.string().trim().max(500).default(''),
  days: z.number().int().min(1).max(3650).nullable().default(null),
})
export type Share = {
  id: number
  kind: 'work' | 'list' | 'year'
  ref: number
  title: string
  path: string
  createdAt: string
  expiresAt: string | null
}
/** Una fecha que existe. Al leer lo de otro Voyen, una inventada rompería la pantalla que la muestra. */
export const Day = z.string().refine(d => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)))
export const KindSlug = z.string().regex(/^[a-z0-9-]{1,40}$/)
/** El resumen de un año. También va en el perfil público. */
export const YearFigures = z.object({
  minutes: z.number(),
  finished: z.number(),
  activeDays: z.number(),
  streak: z.number(),
  kinds: z.array(z.object({ kind: KindSlug, minutes: z.number(), works: z.number() })).max(40),
  days: z.array(z.object({ day: Day, minutes: z.number() })).max(366),
})
export function yearFigures(db: DB, userId: number, year: number): z.output<typeof YearFigures> {
  const y = stats(db, userId, year, true)
  return {
    minutes: y.minutes,
    finished: db.get(
      "select count(distinct v.work_id) n from events v join entries e on e.work_id=v.work_id and e.user_id=v.user_id where v.user_id=? and e.status='done' and e.hidden=0 and v.day between ? and ?",
      userId,
      `${year}-01-01`,
      `${year}-12-31`,
    )!.n,
    activeDays: y.activeDays,
    streak: y.streak.best,
    kinds: y.byKind.map(k => ({ kind: k.kind, minutes: k.minutes, works: k.works })),
    days: y.days.map(d => ({ day: d.day, minutes: d.minutes })),
  }
}
/** Lo que sale a internet. Se arma campo por campo: lo que no está aquí no se comparte. */
export const Shared = z.object({
  app: z.literal('voyen'),
  share: z.literal(1),
  kind: z.enum(['work', 'list', 'year']),
  title: z.string().max(500),
  by: z.string().max(60).nullable(),
  message: z.string().max(1000),
  updatedAt: z.string().max(40),
  items: z
    .array(
      Item.extend({
        kind: KindSlug,
        /** Número de la obra en ese Voyen: solo sirve para pedir su portada. */
        n: z.number().int(),
        cover: z.boolean(),
        rating: z.number().min(0).max(5).nullable(),
        note: z.string().max(1000),
      }),
    )
    .max(1000),
  year: YearFigures.nullable(),
})
export type Shared = z.output<typeof Shared>

const titleOf = (db: DB, s: Row): string =>
  s.kind === 'year'
    ? String(s.ref)
    : (db.get(
        s.kind === 'list'
          ? 'select name t from lists where id=? and user_id=?'
          : 'select title t from works where id=? and user_id=?',
        s.ref,
        s.user_id,
      )?.t ?? '')
const slug = (t: string) =>
  norm(t)
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '')
const shape = (db: DB, s: Row): Share => {
  const title = titleOf(db, s),
    name = s.kind === 'year' ? `mi-${s.ref}` : slug(title)
  return {
    id: s.id,
    kind: s.kind,
    ref: s.ref,
    title,
    // El nombre es decorativo; la llave es el código al azar del final, que no lleva guiones.
    path: `/c/${name ? `${encodeURIComponent(name)}-` : ''}${s.code}`,
    createdAt: s.created_at,
    expiresAt: s.expires_at,
  }
}
export const shares = (db: DB, me: number) =>
  db.all('select * from shares where user_id=? order by id desc', me).map(s => shape(db, s))
export function createShare(db: DB, me: number, b: z.output<typeof ShareInput>) {
  if (b.kind === 'work') entryRow(db, me, b.ref)
  if (b.kind === 'list' && !db.get('select 1 from lists where id=? and user_id=?', b.ref, me))
    throw notFound('Esa lista ya no existe')
  if (b.kind === 'year' && (b.ref < 1900 || b.ref > 2200)) throw new AppError(422, 'Año no válido')
  if ((db.get('select count(*) n from shares where user_id=?', me)!.n as number) >= 500)
    throw new AppError(422, 'Ya tienes 500 enlaces. Quita alguno')
  const { lastInsertRowid } = db.run(
    'insert into shares(user_id,code,kind,ref,options,created_at,expires_at) values(?,?,?,?,?,?,?)',
    me,
    randomBytes(12).toString('hex'),
    b.kind,
    b.ref,
    JSON.stringify({ name: b.name, ratings: b.ratings, message: b.message }),
    now(),
    b.days ? new Date(Date.now() + b.days * 864e5).toISOString() : null,
  )
  return shape(db, db.get('select * from shares where id=?', lastInsertRowid)!)
}
export const removeShare = (db: DB, me: number, id: number) =>
  db.run('delete from shares where id=? and user_id=?', id, me)

const CODE = /(?:^|-)([a-f0-9]{24})$/
export const codeIn = (path: string) => CODE.exec(path)?.[1]
const find = (db: DB, code: string) => {
  const s = db.get('select * from shares where code=? and (expires_at is null or expires_at>?)', code, now())
  if (!s) throw notFound('Este enlace ya no existe')
  return s
}
/** Los números de obra que enseña un enlace, en orden. */
function worksOf(db: DB, s: Row): number[] {
  if (s.kind === 'work')
    return db.all('select work_id w from entries where work_id=? and user_id=?', s.ref, s.user_id).map(r => r.w)
  if (s.kind === 'list')
    return db
      .all(
        'select i.work_id w from list_items i join entries e on e.work_id=i.work_id where i.list_id=? and e.hidden=0 order by i.position',
        s.ref,
      )
      .map(r => r.w)
  // Del año: lo mejor calificado de lo que viste, y luego a lo que más tiempo le diste.
  return db
    .all(
      `select v.work_id w from events v join entries e on e.work_id=v.work_id and e.user_id=v.user_id where v.user_id=? and e.hidden=0 and v.day between ? and ?
      group by v.work_id order by e.rating is null,e.rating desc,sum(v.minutes) desc limit 12`,
      s.user_id,
      `${s.ref}-01-01`,
      `${s.ref}-12-31`,
    )
    .map(r => r.w)
}
/** Un podcast privado lleva su clave en la dirección, y una portada pegada a mano puede llevar la de otro servidor. */
const publicUrl = (url: string | null | undefined) => {
  if (!url || !URL.canParse(url)) return null
  const u = new URL(url)
  return u.protocol === 'https:' && !u.search && !u.username && /\.[a-z]{2,}$/i.test(u.hostname) ? url : null
}
export const publicItem = (db: DB, id: number) => {
  const i = itemOf(db, id)
  // Quien lo recibe rechaza la página entera por un año imposible.
  return {
    ...i,
    year: i.year != null && i.year >= 0 && i.year <= 3000 ? i.year : null,
    coverUrl: publicUrl(i.coverUrl),
    ids: i.ids.filter(x => x.provider !== 'rss'),
  }
}
export function shared(db: DB, code: string): Shared {
  const s = find(db, code),
    o = JSON.parse(s.options) as { name: boolean; ratings: boolean; message: string },
    ids = worksOf(db, s)
  if (s.kind === 'work' && !ids.length) throw notFound('Este enlace ya no existe')
  const list = s.kind === 'list' ? db.get('select * from lists where id=?', s.ref) : undefined
  return {
    app: 'voyen',
    share: 1,
    kind: s.kind,
    title: titleOf(db, s),
    by: o.name ? db.get('select name from users where id=?', s.user_id)!.name : null,
    message: o.message || list?.description || '',
    updatedAt: list?.updated_at ?? s.created_at,
    items: ids.map(id => {
      const w = db.get('select cover_url,cover_file from works where id=?', id)!
      return {
        ...publicItem(db, id),
        n: id,
        cover: !!(w.cover_url || w.cover_file),
        rating: o.ratings
          ? (db.get('select rating from entries where work_id=? and user_id=?', id, s.user_id)?.rating ?? null)
          : null,
        note: list ? db.get('select note from list_items where list_id=? and work_id=?', s.ref, id)!.note : '',
      }
    }),
    year: s.kind === 'year' ? yearFigures(db, s.user_id, s.ref) : null,
  }
}
export async function sharedCover(db: DB, dataDir: string, code: string, workId: number) {
  if (!worksOf(db, find(db, code)).includes(workId)) throw notFound()
  return artFile(db, join(dataDir, 'covers'), workId, 'cover')
}

// ---------- Tarjeta para WhatsApp, Discord y demás ----------

/** Solo portadas y la marca: un texto dibujado dependería de las letras instaladas en el servidor. */
export const shareCard = (db: DB, dataDir: string, code: string) => drawCard(db, dataDir, worksOf(db, find(db, code)))
// Una por base de datos: en la nube hay varias en el mismo proceso, y el número de obra se repite.
const drawn = new WeakMap<DB, Map<string, Buffer>>()
export async function drawCard(db: DB, dataDir: string, works: number[]) {
  const ids = works.slice(0, 5),
    key = String(ids),
    cards = drawn.get(db) ?? new Map<string, Buffer>()
  drawn.set(db, cards)
  const hit = cards.get(key)
  if (hit) return hit
  const files = (await Promise.all(ids.map(id => artFile(db, join(dataDir, 'covers'), id, 'cover')))).filter(
    f => f !== null,
  )
  const W = 1200,
    H = 630,
    h = files.length < 3 ? 510 : 330,
    w = Math.round((h * 2) / 3),
    gap = 20,
    x0 = Math.round((W - files.length * w - (files.length - 1) * gap) / 2)
  const round = Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="14" fill="#fff"/></svg>`,
  )
  const art = await Promise.all(
    files.map(async (f, i) => ({
      input: await sharp(f, { limitInputPixels: 60e6 })
        .timeout({ seconds: 10 })
        .resize(w, h, { fit: 'cover' })
        .composite([{ input: round, blend: 'dest-in' }])
        .png()
        .toBuffer(),
      left: x0 + i * (w + gap),
      top: Math.round((H - h) / 2),
    })),
  )
  const band = Buffer.from(
    `<svg width="${W}" height="12"><path d="M0 0H${W}L${W - 10} 6L${W} 12H0Z" fill="#e0087a"/></svg>`,
  )
  const out = await sharp({ create: { width: W, height: H, channels: 3, background: '#0a0a0b' } })
    .composite([...art, { input: band, left: 0, top: H - 12 }])
    .jpeg({ quality: 82 })
    .toBuffer()
  if (cards.size > 50) cards.delete(cards.keys().next().value!)
  cards.set(key, out)
  return out
}

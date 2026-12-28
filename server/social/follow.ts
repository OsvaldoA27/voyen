import { type DB, type Row, now } from '../core/db.ts'
import { AppError, notFound } from '../core/errors.ts'
import { hosted, inside, patient, safeGet } from '../core/net.ts'
import { lan } from '../links/lan.ts'
import { findItem, shrink } from '../sources/jobs.ts'
import { readFile } from 'node:fs/promises'
import { PublicProfile, profileCover, publicProfile } from './profile.ts'

// Seguir a alguien es leer su página pública cada hora. No hay servidor en medio ni aviso a la otra persona:
// se guarda una copia de lo que publica y se cambia por la nueva en cada lectura.

export type Follow = {
  id: number
  name: string
  color: number
  bio: string
  url: string
  checkedAt: string
  error: string | null
}
const own = (db: DB, me: number, id: number) => {
  const f = db.get('select * from follows where id=? and user_id=?', id, me)
  if (!f) throw notFound('Ya no sigues a esta persona')
  return f
}
const dataOf = (f: Row) => JSON.parse(f.data) as PublicProfile
export const follows = (db: DB, me: number): Follow[] =>
  db
    .all('select id,name,color,bio,url,checked_at,error from follows where user_id=? order by name collate nocase', me)
    .map(f => ({
      id: f.id,
      name: f.name,
      color: f.color,
      bio: f.bio,
      url: f.url,
      checkedAt: f.checked_at,
      error: f.error,
    }))

/** Lo que puede pesar la página de alguien, y lo que pueden ocupar todas las que sigue una persona. */
const PAGE = 3e6,
  TOTAL = 40e6
const LOCAL = /^\/u\/([a-z0-9-]{3,30})$/i
const PRIVATE = 'Dirección no permitida'
const isAdmin = (db: DB, me: number) => db.get('select role from users where id=?', me)?.role === 'admin'
/** De la dirección de una página, dónde está el servidor y cómo se llama la persona ahí. */
function split(url: string) {
  const u = new URL(url),
    m = /^(.*)\/u\/([a-z0-9-]{3,30})\/?$/i.exec(u.pathname)
  if (!m) throw new AppError(422, 'Esa dirección no es de una página de Voyen. Termina en /u/ y un nombre')
  return { base: u.origin + m[1], handle: m[2].toLowerCase() }
}
/**
 * Lee algo del otro Voyen. Quien administra también alcanza su red (otro equipo de la casa o de su Tailscale);
 * los demás no, porque serviría para explorar la red del servidor.
 */
async function pull(db: DB, me: number, base: string, path: string, image: boolean): Promise<Buffer> {
  const near = await inside.read?.(base + path)
  if (near) {
    if (!near.ok) throw new AppError(502, `${new URL(base).host} respondió ${near.status}`)
    return Buffer.from(await near.arrayBuffer())
  }
  try {
    // Sin insistir: un servidor que pide esperar no debe retrasar la lectura de los demás. Ya habrá otra vuelta.
    const r = await patient.run(false, () =>
      safeGet(base + path, {
        maxBytes: image ? 8e6 : PAGE,
        accept: image ? /^image\/(jpeg|png|webp|gif|avif)$/ : /^application\/json$/,
      }),
    )
    return r.body
  } catch (e) {
    if (!(e instanceof AppError && e.message === PRIVATE)) throw e
    if (hosted()) throw new AppError(422, 'Ese Voyen está en una red privada y desde aquí no se alcanza')
    if (!isAdmin(db, me))
      throw new AppError(422, 'Ese Voyen está en una red privada. Solo quien administra puede seguirlo')
    return Buffer.from(await lan('Ese Voyen', base, {}).bytes(path))
  }
}
async function read(db: DB, me: number, url: string): Promise<PublicProfile> {
  const local = LOCAL.exec(url)
  if (local) return publicProfile(db, local[1], true)
  const { base, handle } = split(url)
  let j: unknown
  try {
    j = JSON.parse((await pull(db, me, base, `/api/public/u/${handle}?full=1`, false)).toString())
  } catch (e) {
    if (e instanceof SyntaxError) throw new AppError(422, 'Esa dirección no es de un Voyen')
    if (e instanceof AppError && / 404$/.test(e.message))
      throw new AppError(422, 'Esa página no existe o su dueño la apagó')
    throw e
  }
  const r = PublicProfile.safeParse(j)
  if (!r.success) throw new AppError(422, 'Esa página es de una versión de Voyen que no se entiende')
  return r.data
}

/** Guarda lo leído. Lo que usan las listas va en columnas aparte: abrir cada copia entera ocuparía toda la memoria. */
function keep(db: DB, id: number, user: number, d: PublicProfile) {
  const data = JSON.stringify(d),
    others = db.get('select coalesce(sum(length(data)),0) n from follows where user_id=? and id<>?', user, id)!.n
  if (others + data.length > TOTAL)
    throw new AppError(422, 'Las páginas que sigues ya ocupan todo el espacio previsto. Deja de seguir alguna')
  db.run(
    'update follows set name=?,color=?,bio=?,data=?,news=?,checked_at=?,error=null where id=?',
    d.name,
    d.color,
    d.bio,
    data,
    JSON.stringify(newsOf(d)),
    now(),
    id,
  )
}

/** `mine` son los nombres con los que se llega a este servidor: alguien de casa se lee sin salir a la red. */
export async function follow(db: DB, me: number, url: string, mine: string[]) {
  const { base, handle } = split(url),
    at = mine.includes(new URL(base).host) ? `/u/${handle}` : `${base}/u/${handle}`
  if (db.get('select 1 from follows where user_id=? and url=?', me, at))
    throw new AppError(409, 'Ya sigues a esta persona')
  if (db.get('select count(*) n from follows where user_id=?', me)!.n >= 100)
    throw new AppError(422, 'Ya sigues a 100 personas')
  if (LOCAL.test(at) && db.get('select 1 from public_profiles where user_id=? and handle=?', me, handle))
    throw new AppError(422, 'Esa página es la tuya')
  const d = await read(db, me, at),
    t = now()
  return db.tx(() => {
    const id = Number(
      db.run(
        "insert into follows(user_id,url,name,data,created_at,checked_at) values(?,?,?,'{}',?,?) on conflict do nothing",
        me,
        at,
        d.name,
        t,
        t,
      ).lastInsertRowid,
    )
    keep(db, id, me, d)
    return id
  })
}
export const unfollow = (db: DB, me: number, id: number) =>
  db.run('delete from follows where id=? and user_id=?', id, me)

/** Vuelve a leer a quien toca. Si no contesta se conserva lo último, y se dice. */
export const refreshFollows = (db: DB, me?: number) =>
  patient.run(true, async () => {
    const before = new Date(Date.now() - (me ? 60e3 : 3600e3)).toISOString()
    // Una lista de servidores lentos no se queda con el turno: lo que falte sigue en la próxima vuelta.
    const until = Date.now() + 120e3
    for (const f of db.all(
      `select id,user_id,url from follows where checked_at<? ${me ? 'and user_id=?' : ''} order by checked_at limit 200`,
      before,
      ...(me ? [me] : []),
    )) {
      if (Date.now() > until) break
      try {
        keep(db, f.id, f.user_id, await read(db, f.user_id, f.url))
      } catch (e) {
        const why = e instanceof AppError ? e.message : 'No se pudo leer'
        // Si apagó su página, su copia también se va: dejó de querer enseñarlo.
        if (/no existe/.test(why)) {
          const d = dataOf(db.get('select data from follows where id=?', f.id) ?? { data: '{}' }),
            none = { works: [], favorites: [], now: [], reviews: [], history: [], ratings: [], planned: [], lists: [] }
          db.run(
            "update follows set bio='',news='[]',data=?,checked_at=?,error=? where id=?",
            JSON.stringify({ ...d, ...none, bio: '', links: [], numbers: null }),
            now(),
            why,
            f.id,
          )
        } else db.run('update follows set checked_at=?,error=? where id=?', now(), why, f.id)
      }
    }
  })

export async function followCover(db: DB, dataDir: string, me: number, id: number, work: number) {
  const f = own(db, me, id)
  if (!dataOf(f).works.some(w => w.n === work && w.cover)) throw notFound()
  const local = LOCAL.exec(f.url)
  if (local) {
    const file = await profileCover(db, dataDir, local[1], work)
    if (!file) throw notFound()
    return shrink(await readFile(file), 'cover')
  }
  const { base, handle } = split(f.url)
  // Se vuelve a codificar: de fuera solo entra una imagen.
  return shrink(await pull(db, me, base, `/api/public/u/${handle}/covers/${work}`, true), 'cover')
}

// ---------- Novedades y comparación ----------

type Work = PublicProfile['works'][number]
/** Una obra de otra persona, junto con lo que yo tengo de ella. */
export type Theirs = Omit<Work, 'cover'> & {
  src: string | null
  workId: number | null
  mine: { status: string; rating: number | null } | null
}
const theirs = (db: DB, me: number, id: number, w: Work): Theirs => {
  const { cover, ...i } = w,
    workId = findItem(db, me, w) ?? null,
    e = workId ? db.get('select status,rating from entries where user_id=? and work_id=?', me, workId) : null
  return {
    ...i,
    src: cover ? `/api/follows/${id}/covers/${w.n}` : null,
    workId,
    mine: e ? { status: e.status, rating: e.rating } : null,
  }
}
export type News = {
  who: { id: number; name: string; color: number }
  day: string
  work: Theirs
  review: { text: string; spoiler: boolean } | null
  at: { season: number | null; from: number | null; number: number | null } | null
}
type Recent = Pick<News, 'day' | 'review' | 'at'> & { w: Work }
const latest = <T extends { day: string }>(l: T[]) => l.sort((a, b) => b.day.localeCompare(a.day)).slice(0, 60)
/** Lo último de una página, listo para mezclarse con lo de los demás sin volver a abrirla. */
function newsOf(d: PublicProfile): Recent[] {
  const by = new Map(d.works.map(w => [w.n, w])),
    w = (n: number) => by.get(n)!
  return latest([
    ...d.reviews
      .filter(r => by.has(r.n))
      .map(r => ({ day: r.day, w: w(r.n), review: { text: r.text, spoiler: r.spoiler }, at: null })),
    ...d.history
      .filter(h => by.has(h.n))
      .map(h => ({ day: h.day, w: w(h.n), review: null, at: { season: h.season, from: h.from, number: h.number } })),
  ])
}
export function news(db: DB, me: number): News[] {
  let all: (Recent & { who: News['who'] })[] = []
  // De una en una, quedándose solo con lo más nuevo.
  for (const { id } of db.all('select id from follows where user_id=?', me)) {
    const f = db.get('select name,color,news from follows where id=?', id)!,
      who = { id: id as number, name: f.name as string, color: f.color as number }
    all = latest([...all, ...(JSON.parse(f.news) as Recent[]).map(x => ({ ...x, who }))])
  }
  return all.map(({ who, day, w, review, at }) => ({ who, day, work: theirs(db, me, who.id, w), review, at }))
}

/** Media estrella de diferencia cuenta como coincidir. */
const CLOSE = 0.5
export function compare(db: DB, me: number, id: number) {
  const f = own(db, me, id),
    d = dataOf(f),
    all = new Map(d.works.map(w => [w.n, theirs(db, me, id, w)])),
    of = (l: number[]) => l.flatMap(n => all.get(n) ?? []),
    rated = of(d.ratings).filter(w => w.rating != null),
    both = rated.filter(w => w.mine?.rating != null),
    gap = (w: Theirs) => Math.abs(w.rating! - w.mine!.rating!)
  return {
    ...follows(db, me).find(x => x.id === id)!,
    links: d.links,
    /** Sin sus calificaciones no hay qué comparar, y se dice. */
    rates: d.ratings.length > 0,
    both: both.length,
    agree: both.filter(w => gap(w) <= CLOSE).length,
    loved: both.filter(w => w.rating! >= 4 && w.mine!.rating! >= 4).slice(0, 12),
    apart: both
      .filter(w => gap(w) >= 1.5)
      .sort((a, b) => gap(b) - gap(a))
      .slice(0, 8),
    /** Lo que más le gustó y yo no he visto. */
    forYou: rated.filter(w => w.rating! >= 4 && (!w.mine || w.mine.status === 'planned')).slice(0, 18),
    together: of(d.planned)
      .filter(w => w.mine?.status === 'planned')
      .slice(0, 18),
    now: d.now.flatMap(x => {
      const work = all.get(x.n)
      return work ? [{ ...x, work }] : []
    }),
    reviews: d.reviews.slice(0, 20).flatMap(r => {
      const work = all.get(r.n)
      return work ? [{ ...r, work }] : []
    }),
  }
}
export type Compare = ReturnType<typeof compare>

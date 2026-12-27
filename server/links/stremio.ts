import { inflateSync } from 'node:zlib'
import { z } from 'zod'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { fetchJson } from '../core/net.ts'
import { type CaptureInput, capture, findExact } from '../library/capture.ts'
import { captureBefore } from './before.ts'
import type { Service } from './index.ts'

type Config = { email: string; password?: string; session?: string }
/** Hasta dónde se leyó, y cuántas veces se había visto cada película o qué episodios de cada serie. */
type Cursor = { read: number; top: number; seen: Record<string, number | string> }
type Video = { id: string; season?: number; episode?: number; number?: number; released?: string }
type Item = {
  _id: string
  name?: string
  type: string
  state?: { lastWatched?: string | null; timesWatched?: number; video_id?: string | null; watched?: string | null }
}

/** Quien describe cada serie. El orden de sus episodios es el que usa Stremio para guardar los vistos. */
const META: [prefix: RegExp, url: string, kind: 'tv' | 'anime'][] = [
  [/^tt\d+$/, 'https://v3-cinemeta.strem.io/meta/series/', 'tv'],
  [/^kitsu:\d+$/, 'https://anime-kitsu.strem.fun/meta/series/', 'anime'],
]
const idOf = (id: string) =>
  id.startsWith('kitsu:') ? { provider: 'kitsu', externalId: id.slice(6) } : { provider: 'imdb', externalId: id }

async function ask(path: string, body: object) {
  const r = await fetchJson(`https://api.strem.io/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (r?.error)
    throw new AppError(
      422,
      r.error.code === 1
        ? 'La sesión de Stremio terminó. Quita la conexión y vuelve a conectarla'
        : path === 'login'
          ? 'Stremio no aceptó ese correo y contraseña'
          : `Stremio respondió: ${String(r.error.message).slice(0, 100)}`,
    )
  return r?.result
}

export const inOrder = (videos: Video[]) => {
  const t = (v: Video) => (v.released ? Date.parse(v.released) || 0 : -Infinity),
    n = (v: Video) => v.episode ?? v.number ?? -1
  return [...videos].sort((a, b) => (a.season ?? -1) - (b.season ?? -1) || n(a) - n(b) || (t(a) < t(b) ? -1 : 1))
}
/**
 * Los episodios vistos vienen como `{último visto}:{cuántos hay hasta él}:{bits comprimidos}`. El último visto sirve
 * de ancla: si la serie ganó episodios antes o después, los bits se recorren hasta que coincida.
 */
export function watchedIn(field: string, ids: string[]) {
  const p = field.split(':'),
    bits = p.pop()!,
    length = Number(p.pop()),
    at = ids.indexOf(p.join(':'))
  if (at < 0 || !Number.isInteger(length)) return []
  let b: Buffer
  try {
    b = inflateSync(Buffer.from(bits, 'base64'), { maxOutputLength: 1e5 })
  } catch {
    return []
  }
  const shift = length - at - 1
  return ids.filter((_, i) => i + shift >= 0 && ((b[(i + shift) >> 3] ?? 0) >> ((i + shift) & 7)) & 1)
}

/** De episodios sueltos a tramos seguidos, para no anotar uno por uno una serie entera. */
function runs(list: { season: number; number: number }[]) {
  const out: { season: number; from: number; number: number }[] = []
  for (const e of list) {
    const l = out.at(-1)
    if (l && l.season === e.season && l.number + 1 === e.number) l.number = e.number
    else out.push({ season: e.season, from: e.number, number: e.number })
  }
  return out
}

function putMovie(db: DB, user: number, x: Item, first: boolean) {
  const last = Date.parse(x.state!.lastWatched ?? '') || 0,
    c: CaptureInput = {
      ...base(x, 'movie'),
      at: last ? new Date(Math.min(last, Date.now())).toISOString() : null,
      dedupeKey: `stremio:${x._id}:${x.state!.timesWatched}`,
    }
  // Al conectar, lo que ya habías anotado aquí es la misma vista, no otra.
  const ids = first ? findExact(db, user, c) : []
  if (ids.length === 1 && db.get('select 1 from events where user_id=? and work_id=?', user, ids[0])) return
  capture(db, user, c)
}
const base = (x: Item, kind: string) => ({
  kind,
  title: x.name!,
  platform: 'Stremio',
  source: 'stremio',
  sure: true,
  externalIds: [idOf(x._id)],
})

function putEpisodes(db: DB, user: number, x: Item, kind: 'tv' | 'anime', fresh: Video[], since: number) {
  const last = Date.parse(x.state!.lastWatched ?? '') || 0,
    list = fresh.map(v => ({ id: v.id, season: v.season ?? 1, number: v.episode ?? v.number ?? 0 })),
    now = Date.now()
  // Marcar una temporada entera no es verla: en el rato que pasó no caben tantos episodios.
  const real = since > 0 && last > since && list.length * 10 * 60e3 <= now - since + 10 * 60e3,
    // Al conectar solo se sabe cuándo fue el último que abriste.
    // Si no, solo se sabe cuándo fue el último que abriste.
    dated = real ? list : last > since ? list.filter(e => e.id === x.state!.video_id) : []
  for (const r of runs(list.filter(e => !dated.includes(e))))
    captureBefore(
      db,
      user,
      { ...base(x, kind), season: r.season, numberFrom: r.from === r.number ? null : r.from, number: r.number },
      last,
    )
  for (const e of dated) {
    const c = {
      ...base(x, kind),
      season: e.season,
      number: e.number,
      at: new Date(Math.min(last, now)).toISOString(),
      dedupeKey: `stremio:${e.id}:${x.state!.lastWatched}`,
    }
    since ? capture(db, user, c) : captureBefore(db, user, c, last)
  }
}

export const stremio: Service<Config> = {
  config: z.object({ email: z.email().max(200), password: z.string().min(1).max(200) }),
  secret: ['session'],
  enrich: true,
  /** La contraseña se usa una vez y no se guarda: se cambia por una sesión, como hace su app. */
  async open({ email, password }) {
    const r = await ask('login', { type: 'Login', email, password, facebook: false })
    if (!r?.authKey) throw new AppError(422, 'Stremio no aceptó ese correo y contraseña')
    return { email, session: r.authKey }
  },
  close: async ({ session }) => void (await ask('logout', { type: 'Logout', authKey: session })),
  check: async c => c.email,
  async sync({ db, user, config, cursor, save }) {
    const old = (cursor ? JSON.parse(cursor) : { read: 0, top: 0, seen: {} }) as Cursor,
      auth = { authKey: config.session, collection: 'libraryItem' },
      read = Date.now(),
      seen = { ...old.seen }
    // Primero qué cambió y luego solo eso: una biblioteca de años pesa varios megas.
    const changed = ((await ask('datastoreMeta', auth)) as [string, number][])
      .filter(([, at]) => at > old.top)
      .sort((a, b) => a[1] - b[1])
    save(cursor)
    let top = old.top
    for (let i = 0; i < changed.length; i += 100) {
      const part = changed.slice(i, i + 100),
        items = (await ask('datastoreGet', { ...auth, ids: part.map(x => x[0]), all: false })) as Item[]
      for (const x of items) {
        if (!x?.name || !x.state) continue
        if (x.type === 'movie' && /^tt\d+$/.test(x._id)) {
          const n = x.state.timesWatched ?? 0
          if (n > ((seen[x._id] as number) ?? 0)) putMovie(db, user, x, !cursor)
          seen[x._id] = n
        } else if (x.type === 'series' && x.state.watched && x.state.watched !== seen[x._id]) {
          const meta = META.find(m => m[0].test(x._id))
          if (!meta) continue
          const m = await fetchJson(`${meta[1]}${x._id}.json`).catch(e => {
            // Una ficha que ya no existe no debe frenar a las demás.
            if (e instanceof AppError && e.status === 404) return null
            throw e
          })
          const videos = inOrder(m?.meta?.videos ?? []),
            ids = videos.map(v => v.id),
            before = new Set(seen[x._id] ? watchedIn(String(seen[x._id]), ids) : []),
            now = new Set(watchedIn(x.state.watched, ids)),
            fresh = videos.filter(v => now.has(v.id) && !before.has(v.id))
          if (fresh.length) db.tx(() => putEpisodes(db, user, x, meta[2], fresh, old.read))
          seen[x._id] = x.state.watched
        }
      }
      top = Math.max(top, part.at(-1)![1])
      // Si se corta aquí, sigue donde iba, y lo que falta aún cuenta como la misma lectura.
      save(JSON.stringify({ read: old.read, top, seen } satisfies Cursor))
    }
    save(JSON.stringify({ read, top, seen } satisfies Cursor))
  },
}

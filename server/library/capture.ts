import { type DB, type Row, now } from '../core/db.ts'
import { addAlias, ensureEntry, entryRow, saveWork } from './works.ts'
import { kindOf } from './kinds.ts'
import { logEvent, type LogInput } from './events.ts'
import { progressOf, unitsIn } from './progress.ts'
import { tzOf } from '../core/config.ts'
import { relatedTo } from './groups.ts'
import { AppError, notFound } from '../core/errors.ts'
import { localDay, norm, similarity, instantOf } from '../core/text.ts'
import { youtubeId } from '../sources/providers/youtube.ts'

export type CaptureInput = LogInput & {
  kind: string
  title: string
  creator?: string | null
  coverUrl?: string | null
  year?: number | null
  externalIds?: { provider: string; externalId: string }[]
  total?: number | null
  /** La fuente sabe con certeza qué obra es: si no la tienes, se agrega en lugar de preguntar. */
  sure?: boolean
}
export type CaptureResult = {
  status: 'logged' | 'duplicate' | 'pending' | 'ignored'
  workId?: number
  eventId?: number
  title?: string
  captureId?: number
  /** Cuántos capítulos se anotaron, cuando se mandó un tramo ya visto. */
  count?: number
}
export type Episode = { season?: number | null; number: number }

// Las fuentes de anime separan cada temporada en su propia ficha: "Título" T2 se busca como "titulo season 2".
const aliasKey = (c: { title: string; season?: number | null }, mode: string) =>
  norm(c.title) + (mode === 'count' && (c.season ?? 1) > 1 ? ` season ${c.season}` : '')

/** Fichas de la biblioteca que coinciden exactamente. Más de una significa duda. */
export function findExact(db: DB, userId: number, c: CaptureInput): number[] {
  for (const x of c.externalIds ?? []) {
    const r = db.get(
      'select x.work_id from external_ids x join entries e on e.work_id=x.work_id and e.user_id=? where x.provider=? and x.external_id=?',
      userId,
      x.provider,
      x.externalId,
    )
    if (r) return [r.work_id]
  }
  const kind = kindOf(db, c.kind),
    hasUnit = c.number != null || c.season != null
  const by = (n: string) =>
    db.all(
      'select distinct a.work_id id,a.learned,w.kind,w.year from aliases a join entries e on e.work_id=a.work_id and e.user_id=? join works w on w.id=a.work_id where a.norm=? and a.grp=?',
      userId,
      n,
      kind.group,
    )
  const plausible = (r: Row) =>
    r.learned ||
    ((kind.mode === 'once') === (kindOf(db, r.kind).mode === 'once') &&
      !(hasUnit && r.kind === 'movie') &&
      !(c.year && r.year && Math.abs(c.year - r.year) > 1))
  let rows = by(aliasKey(c, 'count')).filter(plausible)
  if (!rows.length && (c.season ?? 1) > 1)
    rows = by(norm(c.title)).filter(r => plausible(r) && kindOf(db, r.kind).mode === 'episodes')
  const learned = rows.filter(r => r.learned)
  if (learned.length === 1) return [learned[0].id]
  const same = rows.filter(r => r.kind === c.kind)
  return (same.length ? same : rows).map(r => r.id)
}

const videoOf = (c: { url?: string | null }) => (c.url ? youtubeId(c.url) : null)
export function dedupeKeyOf(db: DB, userId: number, c: CaptureInput) {
  if (c.dedupeKey) return c.dedupeKey
  const day = c.at ? localDay(c.at, tzOf(db, userId)) : 'x',
    v = videoOf(c)
  return v
    ? `youtube:${v}:${day}`
    : `${kindOf(db, c.kind).group}:${norm(c.title)}:${c.season ?? c.year ?? ''}:${c.number ?? norm(c.label ?? '')}:${day}`
}

export function capture(db: DB, userId: number, c: CaptureInput): CaptureResult {
  if (!c.title?.trim()) throw new AppError(422, 'Falta el título')
  const kind = kindOf(db, c.kind)
  // Sin fecha es ahora. Nulo es "ya lo había visto y no sé cuándo".
  c = { ...c, at: c.at ? instantOf(c.at, tzOf(db, userId)) : c.at === null ? null : now() }
  // Del 1 al 9 y del 5 al 9 son tramos distintos aunque acaben igual.
  c.dedupeKey = dedupeKeyOf(db, userId, c) + (c.at === null && !c.dedupeKey && c.numberFrom ? `:${c.numberFrom}` : '')
  return db.tx(() => {
    const n = `${kind.group}:${norm(c.title)}`
    if (db.get('select 1 from ignored where user_id=? and norm=?', userId, n)) return { status: 'ignored' }
    let ids = findExact(db, userId, c)
    // En YouTube el canal es exacto: no hay nada que preguntar.
    if (!ids.length && (kind.slug === 'channel' || c.sure)) {
      const id = saveWork(db, userId, {
        kind: c.kind,
        title: c.title,
        creator: c.creator,
        coverUrl: c.coverUrl,
        total: c.total,
        also: c.externalIds,
      })
      ensureEntry(db, userId, id, 'active')
      ids = [id]
    }
    if (ids.length === 1) {
      const r = logCapture(db, userId, ids[0], c)
      return {
        status: r.duplicate ? 'duplicate' : 'logged',
        workId: ids[0],
        eventId: r.id,
        title: entryRow(db, userId, ids[0]).title,
        count: r.count,
      }
    }
    if (db.get('select 1 from events where user_id=? and dedupe_key=?', userId, c.dedupeKey!))
      return { status: 'duplicate' }
    const r = db.run(
      'insert or ignore into captures(user_id,kind,title,norm,payload,at,dedupe_key,created_at) values(?,?,?,?,?,?,?,?)',
      userId,
      c.kind,
      c.title.trim(),
      n,
      JSON.stringify(c),
      c.at!,
      c.dedupeKey!,
      now(),
    )
    return r.changes
      ? { status: 'pending', captureId: Number(r.lastInsertRowid), title: c.title }
      : { status: 'duplicate', title: c.title }
  })
}

/** Netflix dice "E5" sin temporada: se busca por el título del episodio, luego por número único y al final se asume la temporada en curso. */
function seasonOf(db: DB, userId: number, workId: number, c: CaptureInput) {
  const u = db.all('select season,title from units where work_id=? and number=? and season>0', workId, c.number!)
  const hit = c.label ? u.filter(x => x.title && norm(x.title) === norm(c.label!)) : []
  if (hit.length === 1) return hit[0].season as number
  if (u.length === 1) return u[0].season as number
  return (
    (db.get(
      'select season from events where user_id=? and work_id=? and season>0 order by at desc,id desc limit 1',
      userId,
      workId,
    )?.season as number) ?? 1
  )
}

/**
 * Pasa la numeración del sitio a la de tu ficha. Crunchyroll sigue contando entre temporadas: su T2 empieza en el
 * E171, y en tu ficha es el 1.
 */
export function placer(db: DB, userId: number, workId: number) {
  const row = entryRow(db, userId, workId),
    mode = kindOf(db, row.kind).mode
  if (mode === 'episodes') {
    const seasons = db.all(
      'select season s,count(*) n,max(number) top from units where work_id=? and season>0 group by season',
      workId,
    )
    return (season: number, number: number) => {
      const top = seasons.find(x => x.s === season)?.top ?? 0,
        before = seasons.reduce((n, x) => n + (x.s < season ? x.n : 0), 0)
      // Un poco más que el último conocido es un estreno que la fuente aún no trae, no otra numeración.
      return number > top + 3 && number > before && number - before <= top ? number - before : number
    }
  }
  if (mode !== 'count') return (_: number, number: number) => number
  const reached = row.total ?? (progressOf(db, row).number ?? 0) + 24
  let before: number | null = null
  // ponytail: sin total se pide una distancia de más de 24, así que una temporada corta en emisión se queda como viene.
  return (_: number, number: number) => {
    if (number <= reached) return number
    before ??= relatedTo(db, userId, row)
      .owned.filter(x => x.role === 'before' && x.kind === row.kind)
      .reduce((n, x) => n + (x.progress.total ?? 0), 0)
    return before && number > before && number - before <= (row.total ?? Infinity) ? number - before : number
  }
}

/** Dice qué capítulos no están anotados, en la numeración de tu ficha. */
function finder(db: DB, userId: number, workId: number) {
  const row = entryRow(db, userId, workId),
    byEpisode = kindOf(db, row.kind).mode === 'episodes',
    place = placer(db, userId, workId)
  const ev = db.all(
    'select season,number_from,number from events where user_id=? and work_id=? and number is not null',
    userId,
    workId,
  )
  const top = ev.reduce((m, e) => Math.max(m, e.number), 0)
  return (e: Episode) => {
    const season = byEpisode ? (e.season ?? seasonOf(db, userId, workId, { kind: row.kind, title: '', ...e })) : null,
      number = place(season ?? 1, e.number)
    const has = byEpisode
      ? ev.some(x => (x.season ?? 1) === season && number >= (x.number_from ?? x.number) && number <= x.number)
      : number <= top // Donde se cuenta corrido, ir en el 178 es haber visto los anteriores.
    return has ? null : { season, number }
  }
}

/** Antes de anotar: qué obra tuya es, dónde vas y cuáles de los que enseña la página te faltan. */
export function check(db: DB, userId: number, c: CaptureInput & { episodes?: Episode[] }) {
  const ids = findExact(db, userId, c)
  if (ids.length !== 1) return { work: null, missing: c.episodes ?? [] }
  const row = entryRow(db, userId, ids[0]),
    { season, number, mode } = progressOf(db, row)
  const missing = mode === 'episodes' || mode === 'count' ? finder(db, userId, ids[0]) : () => null
  return {
    work: { id: ids[0], title: row.title as string, kind: row.kind as string, season, number },
    missing: (c.episodes ?? []).filter(e => missing(e)),
  }
}

/** Un tramo ya visto, sin fecha: solo agrega los que faltan, así que repetirlo no duplica. */
function logSeen(db: DB, userId: number, workId: number, c: CaptureInput) {
  const first = c.numberFrom ?? c.number!,
    missing = finder(db, userId, workId),
    runs: { season: number | null; from: number; to: number }[] = []
  let count = 0,
    id = 0
  for (let n = first; n <= c.number!; n++) {
    const e = missing({ season: c.season, number: n })
    if (!e) continue
    count++
    const last = runs.at(-1)
    if (last && last.season === e.season && last.to + 1 === e.number) last.to = e.number
    else runs.push({ season: e.season, from: e.number, to: e.number })
  }
  for (const r of runs)
    id = logEvent(db, userId, workId, {
      ...c,
      season: r.season,
      numberFrom: r.from === r.to ? null : r.from,
      number: r.to,
      label: first === c.number ? c.label : null,
      dedupeKey: `${c.dedupeKey}:${r.season ?? ''}:${r.from}-${r.to}`,
    }).id
  return { id, duplicate: !count, count }
}

function logCapture(
  db: DB,
  userId: number,
  workId: number,
  c: CaptureInput,
): { id: number; duplicate: boolean; count?: number } {
  const { mode } = kindOf(db, entryRow(db, userId, workId).kind)
  if (c.number != null && (mode === 'episodes' || mode === 'count')) {
    if (c.at === null && Number.isInteger(c.number) && Number.isInteger(c.numberFrom ?? 0))
      return logSeen(db, userId, workId, c)
    const season = mode === 'episodes' ? (c.season ?? seasonOf(db, userId, workId, c)) : c.season
    c = { ...c, season, number: placer(db, userId, workId)(season ?? 1, c.number) }
  }
  // El mismo capítulo por dos vías (extensión y Jellyfin) en menos de 12 horas es una sola vista.
  if (c.at && c.number != null) {
    const near = db.get(
      `select id from events where user_id=? and work_id=? and number=? and season is ? and at between ? and ?`,
      userId,
      workId,
      c.number,
      kindOf(db, entryRow(db, userId, workId).kind).mode === 'episodes' ? (c.season ?? 1) : null,
      new Date(Date.parse(c.at) - 432e5).toISOString(),
      new Date(Date.parse(c.at) + 432e5).toISOString(),
    )
    if (near) return { id: near.id as number, duplicate: true }
  }
  return logEvent(db, userId, workId, c)
}

export function pending(db: DB, userId: number) {
  const groups = new Map<string, any>()
  for (const r of db.all('select * from captures where user_id=? order by created_at desc', userId)) {
    const p = JSON.parse(r.payload) as CaptureInput,
      key = `${r.norm}:${p.season ?? ''}`
    const g =
      groups.get(key) ??
      groups
        .set(key, {
          id: r.id,
          kind: r.kind,
          title: r.title,
          season: p.season ?? null,
          coverUrl: null,
          platform: p.platform ?? null,
          url: p.url ?? null,
          count: 0,
          numbers: [],
          at: r.at,
        })
        .get(key)
    g.count += unitsIn({ number_from: p.numberFrom ?? null, number: p.number ?? null })
    if (p.numberFrom != null) g.numbers.push(p.numberFrom)
    if (p.number != null) g.numbers.push(p.number)
  }
  const lib = db.all(
    'select a.norm,a.grp,w.id,w.title,w.kind,w.year from aliases a join entries e on e.work_id=a.work_id and e.user_id=? join works w on w.id=a.work_id',
    userId,
  )
  return [...groups.values()].map(g => {
    const n = norm(g.title),
      grp = kindOf(db, g.kind).group,
      best = new Map<number, any>()
    for (const a of lib)
      if (a.grp === grp) {
        const score = similarity(n, a.norm)
        if (score >= 0.4 && score > (best.get(a.id)?.score ?? 0))
          best.set(a.id, { id: a.id, title: a.title, kind: a.kind, year: a.year, score })
      }
    return {
      ...g,
      numbers: g.numbers.sort((a: number, b: number) => a - b),
      suggestions: [...best.values()].sort((a, b) => b.score - a.score).slice(0, 4),
    }
  })
}

const siblings = (db: DB, userId: number, id: number) => {
  const c = db.get('select * from captures where id=? and user_id=?', id, userId)
  if (!c) throw notFound('Ese registro ya se resolvió')
  const season = JSON.parse(c.payload).season ?? null
  return {
    c,
    all: db
      .all('select * from captures where user_id=? and norm=? order by at', userId, c.norm)
      .filter(x => (JSON.parse(x.payload).season ?? null) === season),
  }
}

/** Asigna la captura y todas sus hermanas, y aprende el nombre para no volver a preguntar. */
export function resolveCapture(db: DB, userId: number, id: number, workId: number) {
  return db.tx(() => {
    const { c, all } = siblings(db, userId, id),
      work = entryRow(db, userId, workId),
      kind = kindOf(db, work.kind)
    const p = JSON.parse(c.payload) as CaptureInput
    addAlias(db, workId, kindOf(db, c.kind).group, aliasKey(p, kind.mode), true)
    let logged = 0
    for (const x of all) {
      const i = JSON.parse(x.payload) as CaptureInput
      if ((kind.mode === 'position' && i.number == null) || (kind.mode === 'time' && !i.minutes)) continue
      if (!logCapture(db, userId, workId, i).duplicate) logged++
    }
    for (const x of all) db.run('delete from captures where id=?', x.id)
    return logged
  })
}
export function dismissCapture(db: DB, userId: number, id: number, forever: boolean) {
  db.tx(() => {
    const { c, all } = siblings(db, userId, id)
    for (const x of all) db.run('delete from captures where id=?', x.id)
    if (forever) db.run('insert or ignore into ignored values(?,?)', userId, c.norm)
  })
}

// ---------- Webhooks ----------

const numOrNull = (v: unknown) => (v == null || v === '' || Number.isNaN(+(v as string)) ? null : +(v as string))
export function fromJellyfin(b: any): CaptureInput | null {
  if (
    b?.NotificationType !== 'PlaybackStop' ||
    !(b.PlayedToCompletion === true || b.PlayedToCompletion === 'True' || b.PlayedToCompletion === 'true')
  )
    return null
  const ep = b.ItemType === 'Episode'
  if (!ep && b.ItemType !== 'Movie') return null
  const ids = [
    ['imdb', b.Provider_imdb],
    ['tmdb', b.Provider_tmdb && `movie/${b.Provider_tmdb}`],
  ] as const
  // Un archivo que Jellyfin no reconoció llega con su nombre tal cual: "Dark S01E02" o "Coco (2017)".
  const name = String(b.Name ?? ''),
    code = /\bS(\d{1,3})\s?E(\d{1,4})\b/i.exec(name),
    film = /^(.+?) \((\d{4})\)$/.exec(name)
  return {
    kind: ep ? 'tv' : 'movie',
    title: ep ? (b.SeriesName ?? '') : (film?.[1] ?? name),
    year: ep ? null : numOrNull(b.Year) || numOrNull(film?.[2]),
    season: ep ? (numOrNull(b.SeasonNumber) ?? numOrNull(code?.[1])) : null,
    number: ep ? (numOrNull(b.EpisodeNumber) ?? numOrNull(code?.[2])) : null,
    label: ep && !code ? name : null,
    platform: 'Jellyfin',
    device: b.DeviceName ?? null,
    source: 'jellyfin',
    minutes: b.RunTimeTicks ? Math.round(+b.RunTimeTicks / 6e8) : null,
    // En episodios los identificadores son del episodio, no de la serie: no sirven para buscar la ficha.
    externalIds: ep
      ? []
      : ids.filter(x => x[1]).map(([provider, externalId]) => ({ provider, externalId: String(externalId) })),
  }
}
export function fromPlex(b: any): CaptureInput | null {
  if (b?.event !== 'media.scrobble') return null
  const m = b.Metadata ?? {},
    ep = m.type === 'episode'
  if (!ep && m.type !== 'movie') return null
  return {
    kind: ep ? 'tv' : 'movie',
    title: ep ? m.grandparentTitle : m.title,
    year: ep ? null : (m.year ?? null),
    season: ep ? m.parentIndex : null,
    number: ep ? m.index : null,
    label: ep ? m.title : null,
    platform: 'Plex',
    device: b.Player?.title ?? null,
    source: 'plex',
    minutes: m.duration ? Math.round(m.duration / 6e4) : null,
    externalIds: ep
      ? []
      : (m.Guid ?? [])
          .map((g: any) => /^(imdb|tmdb):\/\/(.+)$/.exec(g.id))
          .filter(Boolean)
          .map((x: any) => ({ provider: x[1], externalId: x[1] === 'tmdb' ? `movie/${x[2]}` : x[2] })),
  }
}

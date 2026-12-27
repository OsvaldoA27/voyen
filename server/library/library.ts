import { type DB, type Row, now } from '../core/db.ts'
import { BUILTIN, type Kind, type Status } from './kinds.ts'
import { localDay, norm, instantOf } from '../core/text.ts'
import { AppError, notFound } from '../core/errors.ts'
import { bestOpen, type Place, searchIn } from '../sources/places.ts'
import { relatedTo, type Relation } from './groups.ts'

export type Unit = {
  season: number
  number: number
  title?: string | null
  runtime?: number | null
  airDate?: string | null
}
export type Details = {
  provider?: string
  externalId?: string
  kind: string
  title: string
  originalTitle?: string | null
  year?: number | null
  creator?: string | null
  coverUrl?: string | null
  backdropUrl?: string | null
  summary?: string | null
  runtime?: number | null
  total?: number | null
  ended?: boolean | null
  genres?: string[]
  links?: { label: string; url: string }[]
  watch?: Place[]
  relations?: Relation[]
  aliases?: string[]
  units?: Unit[]
  also?: { provider: string; externalId: string }[]
}
export type LogInput = {
  season?: number | null
  numberFrom?: number | null
  number?: number | null
  label?: string | null
  minutes?: number | null
  at?: string | null
  platform?: string | null
  device?: string | null
  companions?: string | null
  note?: string | null
  url?: string | null
  rating?: number | null
  source?: string
  dedupeKey?: string | null
  /** Cuánto dura según la fuente, o nulo si no lo dice. Puede ser otra edición: se ajusta a la tuya en vez de rechazarlo. */
  total?: number | null
}

export function kindOf(db: DB, slug: string): Kind {
  const b = BUILTIN.find(k => k.slug === slug)
  if (b) return b
  const c = db.get('select * from kinds where slug=?', slug)
  if (!c) throw new AppError(422, `Tipo desconocido: ${slug}`)
  return { ...(c as any), group: slug, custom: true }
}
export const allKinds = (db: DB): Kind[] => [
  ...BUILTIN,
  ...db.all('select * from kinds order by label').map(k => ({ ...(k as any), group: k.slug, custom: true })),
]

const settingsOf = (db: DB, userId: number) =>
  JSON.parse(db.get('select settings from users where id=?', userId)?.settings ?? '{}') as Record<string, any>
export const tzOf = (db: DB, userId: number) => settingsOf(db, userId).tz || 'UTC'

// ---------- Obras ----------

export function addAlias(db: DB, workId: number, group: string, title: string | null | undefined, learned = false) {
  if (!title?.trim()) return
  db.run(
    'insert into aliases(work_id,grp,norm,learned) values(?,?,?,?) on conflict do update set learned=max(learned,excluded.learned)',
    workId,
    group,
    norm(title),
    +learned,
  )
}

/** La ficha de esta persona para un identificador de catálogo. */
export const workBy = (db: DB, userId: number, provider: string, externalId: string) =>
  db.get(
    'select x.work_id from external_ids x join works w on w.id=x.work_id where x.provider=? and x.external_id=? and w.user_id=?',
    provider,
    externalId,
    userId,
  )?.work_id as number | undefined
/** Un identificador apunta a una sola ficha por persona: si ya es de otra, se queda ahí. */
export const addExternal = (db: DB, userId: number, workId: number, provider: string, externalId: string) => {
  if (!workBy(db, userId, provider, externalId))
    db.run('insert into external_ids(work_id,provider,external_id) values(?,?,?)', workId, provider, externalId)
}

export function saveWork(db: DB, userId: number, d: Details, workId?: number): number {
  const kind = kindOf(db, d.kind)
  return db.tx(() => {
    const known = !workId && d.provider && d.externalId ? workBy(db, userId, d.provider, d.externalId) : undefined
    let id = workId ?? known
    const v = [
      d.kind,
      d.title.trim(),
      d.originalTitle ?? null,
      d.year ?? null,
      d.creator ?? null,
      d.coverUrl ?? null,
      d.summary ?? null,
      d.runtime ?? null,
      d.total ?? null,
      d.ended == null ? null : +d.ended,
      JSON.stringify(d.genres ?? []),
      JSON.stringify(d.links ?? []),
      JSON.stringify(d.watch ?? []),
      JSON.stringify(d.relations ?? []),
      d.provider ? now() : null,
    ] as const
    if (id) {
      const old = db.get('select cover_url from works where id=? and user_id=?', id, userId)
      if (!old) throw notFound()
      // Un dato vacío de la fuente no borra lo que ya había.
      db.run(
        `update works set kind=?,title=?,original_title=coalesce(?,original_title),year=coalesce(?,year),creator=coalesce(?,creator),
        cover_url=coalesce(?,cover_url),summary=coalesce(?,summary),runtime=coalesce(?,runtime),total=coalesce(?,total),ended=coalesce(?,ended),
        genres=?,links=?,watch=?,relations=?,refreshed_at=? where id=?`,
        ...v,
        id,
      )
      if (d.coverUrl && d.coverUrl !== old.cover_url) db.run('update works set cover_file=null where id=?', id)
    } else {
      id = Number(
        db.run(
          `insert into works(kind,title,original_title,year,creator,cover_url,summary,runtime,total,ended,genres,links,watch,relations,refreshed_at,created_at,user_id)
        values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          ...v,
          now(),
          userId,
        ).lastInsertRowid,
      )
    }
    if (d.backdropUrl)
      db.run(
        'update works set backdrop_file=case when backdrop_url is ? then backdrop_file end, backdrop_url=? where id=?',
        d.backdropUrl,
        d.backdropUrl,
        id!,
      )
    for (const x of [
      ...(d.provider && d.externalId ? [{ provider: d.provider, externalId: d.externalId }] : []),
      ...(d.also ?? []),
    ])
      addExternal(db, userId, id!, x.provider, x.externalId)
    for (const a of [d.title, d.originalTitle, ...(d.aliases ?? [])]) addAlias(db, id!, kind.group, a)
    if (d.units?.length && d.kind === 'podcast') {
      // Los RSS recortan episodios viejos: se conserva la numeración ya asignada y solo se agregan los nuevos.
      const have = new Set(db.all('select title from units where work_id=?', id!).map(u => u.title))
      let n = db.get('select max(number) n from units where work_id=?', id!)?.n ?? 0
      for (const u of d.units)
        if (!have.has(u.title ?? null))
          db.run(
            'insert into units values(?,?,?,?,?,?)',
            id!,
            1,
            ++n,
            u.title ?? null,
            u.runtime ?? null,
            u.airDate ?? null,
          )
      db.run('update works set total=? where id=?', n, id!)
    } else if (d.units?.length) {
      db.run('delete from units where work_id=?', id!)
      for (const u of d.units)
        db.run(
          'insert or replace into units values(?,?,?,?,?,?)',
          id!,
          u.season,
          u.number,
          u.title ?? null,
          u.runtime ?? null,
          u.airDate ?? null,
        )
    }
    return id!
  })
}

export function ensureEntry(db: DB, userId: number, workId: number, status: Status = 'planned') {
  const t = now()
  db.run(
    'insert or ignore into entries(user_id,work_id,status,created_at,updated_at) values(?,?,?,?,?)',
    userId,
    workId,
    status,
    t,
    t,
  )
}

export function entryRow(db: DB, userId: number, workId: number) {
  const r = db.get(
    'select e.*, w.* , e.created_at as added_at from entries e join works w on w.id=e.work_id where e.user_id=? and e.work_id=?',
    userId,
    workId,
  )
  if (!r) throw notFound('Esa obra no está en tu biblioteca')
  return r
}

// ---------- Avance ----------

export type Progress = {
  mode: Kind['mode']
  season: number | null
  number: number | null
  seen: number
  total: number | null
  percent: number | null
  minutes: number
  views: number
  next: { season: number | null; number: number | null; title?: string | null; date?: string | null } | null
  upToDate: boolean
  nextAir: { season: number; number: number; title: string | null; date: string } | null
  lastAt: string | null
}

const inEvent = (e: Row, season: number, number: number) =>
  e.number != null && (e.season ?? 1) === season && number >= (e.number_from ?? e.number) && number <= e.number

/** Todo el avance sale de los eventos de la vuelta actual; no se guarda por separado. */
export function progressOf(db: DB, row: Row, today = new Date().toISOString().slice(0, 10)): Progress {
  const kind = kindOf(db, row.kind)
  const all = db.all(
    'select season,number_from,number,label,minutes,at,run,id from events where user_id=? and work_id=? order by id',
    row.user_id,
    row.work_id,
  )
  const ev = all.filter(e => e.run === row.run)
  const minutes = all.reduce((s, e) => s + e.minutes, 0)
  const lastAt = all.reduce<string | null>((m, e) => (e.at && (!m || e.at > m) ? e.at : m), null)
  const base = {
    mode: kind.mode,
    minutes,
    views: 0,
    lastAt,
    nextAir: null,
    upToDate: false,
    season: null,
    number: null,
    next: null,
  }

  if (kind.mode === 'once')
    return {
      ...base,
      views: all.length,
      seen: +!!ev.length,
      total: 1,
      percent: ev.length ? 100 : 0,
      upToDate: !!ev.length,
    }
  if (kind.mode === 'time') return { ...base, views: all.length, seen: ev.length, total: row.total, percent: null }

  if (kind.mode === 'episodes') {
    const units = db.all(
      'select season,number,title,air_date from units where work_id=? and season>0 order by season,number',
      row.work_id,
    )
    const numbered = ev.filter(e => e.number != null)
    let last: { season: number; number: number } | null = null
    for (const e of numbered) {
      const s = e.season ?? 1
      if (!last || s > last.season || (s === last.season && e.number > last.number))
        last = { season: s, number: e.number }
    }
    if (!units.length) {
      const seen = new Set(ev.map(e => (e.number != null ? `${e.season}x${e.number}` : `l${e.season}${e.label}`))).size
      return {
        ...base,
        season: last?.season ?? null,
        number: last?.number ?? null,
        seen,
        total: row.total,
        percent: row.total ? pct(seen, row.total) : null,
        next: last ? { season: last.season, number: last.number + 1 } : { season: 1, number: 1 },
      }
    }
    const aired = units.filter(u => (u.air_date && u.air_date <= today) || (!u.air_date && row.ended))
    const seen = units.filter(u => numbered.some(e => inEvent(e, u.season, u.number))).length
    // Se sigue después del último visto: un hueco anterior no te regresa al principio.
    const after = last
      ? aired.filter(u => u.season > last!.season || (u.season === last!.season && u.number > last!.number))
      : aired
    const n = after[0]
    const f = units.find(u => u.air_date && u.air_date > today)
    return {
      ...base,
      season: last?.season ?? null,
      number: last?.number ?? null,
      seen,
      total: units.length,
      percent: pct(seen, units.length),
      next: n ? { season: n.season, number: n.number, title: n.title, date: n.air_date } : null,
      upToDate: !n && !!last,
      nextAir: f ? { season: f.season, number: f.number, title: f.title, date: f.air_date } : null,
    }
  }

  // count y position
  const number = ev.reduce<number | null>(
    (m, e) => (e.number != null && (m == null || e.number > m) ? e.number : m),
    null,
  )
  const seen = kind.mode === 'position' ? (number ?? 0) : (number ?? ev.length)
  const finished = row.total != null && seen >= row.total
  return {
    ...base,
    number,
    seen,
    total: row.total,
    percent: row.total ? pct(seen, row.total) : null,
    upToDate: finished,
    next:
      finished || kind.slug === 'channel'
        ? null
        : kind.mode === 'position'
          ? { season: null, number: null }
          : {
              season: null,
              number: Math.floor(number ?? 0) + 1,
              title: db.get(
                'select title from units where work_id=? and season=1 and number=?',
                row.work_id,
                Math.floor(number ?? 0) + 1,
              )?.title,
            },
  }
}
const pct = (a: number, b: number) => Math.min(100, Math.round((a / b) * 100))

/** Unidades que cubre un evento: del 12 al 30 son 19 capítulos. */
export const unitsIn = (e: { number_from: number | null; number: number | null }) =>
  e.number == null || e.number_from == null ? 1 : Math.max(1, Math.floor(e.number) - Math.ceil(e.number_from) + 1)

// ---------- Eventos ----------

function estimate(
  db: DB,
  row: Row,
  kind: Kind,
  i: { season: number | null; from: number | null; number: number | null; label: string | null },
) {
  if (kind.mode === 'episodes' && i.number != null) {
    const us = db.all(
      'select runtime from units where work_id=? and season=? and number between ? and ?',
      row.work_id,
      i.season ?? 1,
      i.from ?? i.number,
      i.number,
    )
    if (us.length) return us.reduce((s, u) => s + (u.runtime ?? row.runtime ?? kind.minutes), 0)
  }
  return unitsIn({ number_from: i.from, number: i.number }) * (row.runtime ?? kind.minutes)
}

export function logEvent(db: DB, userId: number, workId: number, i: LogInput): { id: number; duplicate: boolean } {
  return db.tx(() => {
    const row = entryRow(db, userId, workId),
      kind = kindOf(db, row.kind)
    if (i.dedupeKey) {
      const dup = db.get('select id from events where user_id=? and dedupe_key=?', userId, i.dedupeKey)
      if (dup) return { id: dup.id, duplicate: true }
    }
    const season = kind.mode === 'episodes' ? (i.season ?? 1) : null
    let number = kind.mode === 'once' || kind.mode === 'time' ? null : (i.number ?? null)
    let from = number == null ? null : (i.numberFrom ?? null)
    if (kind.mode === 'position') {
      if (number == null) throw new AppError(422, 'Indica hasta dónde llegaste')
      if (row.total && i.total !== undefined) {
        // Llegar al final de su edición es llegar al final de la tuya, sea más larga o más corta.
        number = i.total && number >= i.total ? row.total : Math.min(number, row.total)
        if (from != null) from = Math.min(from, number!)
      } else if (row.total && number > row.total) throw new AppError(422, `Solo llega a ${row.total}`)
      const prev =
        db.get('select max(number) m from events where user_id=? and work_id=? and run=?', userId, workId, row.run)
          ?.m ?? 0
      if (from == null) from = number! > prev ? prev + 1 : number
    }
    if (from != null && from > number!) throw new AppError(422, 'El inicio del rango es mayor que el final')
    if (kind.mode === 'time' && !(i.minutes! > 0)) throw new AppError(422, 'Indica cuánto tiempo jugaste')
    if (i.at && Number.isNaN(Date.parse(i.at))) throw new AppError(422, 'Fecha no válida')
    const at = i.at ? instantOf(i.at, tzOf(db, userId)) : null
    const minutes = i.minutes ?? estimate(db, row, kind, { season, from, number, label: i.label ?? null })
    const s = (v?: string | null) => v?.trim() || null
    const { lastInsertRowid } = db.run(
      `insert into events(user_id,work_id,run,season,number_from,number,label,minutes,estimated,at,day,platform,device,companions,note,url,rating,source,dedupe_key,created_at)
      values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      userId,
      workId,
      row.run,
      season,
      from,
      number,
      s(i.label),
      minutes,
      +(i.minutes == null),
      at,
      at && localDay(at, tzOf(db, userId)),
      s(i.platform),
      s(i.device),
      s(i.companions),
      s(i.note),
      s(i.url),
      i.rating ?? null,
      i.source ?? 'manual',
      i.dedupeKey ?? null,
      now(),
    )
    if (s(i.url) && kind.mode !== 'once' && kind.slug !== 'channel')
      db.run('update entries set resume_url=? where user_id=? and work_id=?', s(i.url), userId, workId)
    settle(db, userId, workId, true)
    return { id: Number(lastInsertRowid), duplicate: false }
  })
}

/** Ajusta el estado tras un cambio en el historial. */
export function settle(db: DB, userId: number, workId: number, added: boolean) {
  const row = entryRow(db, userId, workId),
    p = progressOf(db, row)
  const complete =
    p.mode === 'once'
      ? p.seen > 0
      : p.mode === 'episodes'
        ? p.upToDate && !!row.ended && !p.nextAir
        : p.mode !== 'time' && p.upToDate && row.ended !== 0
  let status: Status = row.status
  if (complete) status = 'done'
  else if (added) status = 'active'
  else if (status === 'done' && p.mode !== 'time') status = p.seen ? 'active' : 'planned'
  // Sin registro nuevo ni cambio de estado no hubo actividad: renovar datos no debe reordenar Inicio.
  if (added || status !== row.status)
    db.run('update entries set status=?, updated_at=? where user_id=? and work_id=?', status, now(), userId, workId)
}

export function updateEvent(db: DB, userId: number, id: number, i: LogInput) {
  return db.tx(() => {
    const e = db.get('select * from events where id=? and user_id=?', id, userId)
    if (!e) throw notFound()
    const pick = <T>(k: keyof LogInput, old: T) => (k in i ? (i[k] ?? null) : old) as T
    const at = 'at' in i ? (i.at ? instantOf(i.at, tzOf(db, userId)) : null) : e.at
    const season = pick('season', e.season),
      number = pick('number', e.number),
      from = pick('numberFrom', e.number_from)
    if (from != null && number != null && from > number)
      throw new AppError(422, 'El inicio del rango es mayor que el final')
    const row = entryRow(db, userId, e.work_id),
      kind = kindOf(db, row.kind)
    const manual = i.minutes != null
    const minutes = manual
      ? i.minutes!
      : e.estimated
        ? estimate(db, row, kind, { season, from, number, label: null })
        : e.minutes
    db.run(
      'update events set season=?,number_from=?,number=?,label=?,minutes=?,estimated=?,at=?,day=?,platform=?,device=?,companions=?,note=?,url=?,rating=? where id=?',
      season,
      from,
      number,
      pick('label', e.label),
      minutes,
      manual ? 0 : e.estimated,
      at,
      at && localDay(at, tzOf(db, userId)),
      pick('platform', e.platform),
      pick('device', e.device),
      pick('companions', e.companions),
      pick('note', e.note),
      pick('url', e.url),
      pick('rating', e.rating),
      id,
    )
    settle(db, userId, e.work_id, false)
    return e.work_id as number
  })
}

export function deleteEvent(db: DB, userId: number, id: number) {
  return db.tx(() => {
    const e = db.get('select work_id from events where id=? and user_id=?', id, userId)
    if (!e) throw notFound()
    db.run('delete from events where id=?', id)
    settle(db, userId, e.work_id, false)
    return e.work_id as number
  })
}

export function logNext(db: DB, userId: number, workId: number, extra: LogInput) {
  const row = entryRow(db, userId, workId),
    p = progressOf(db, row)
  if (p.mode === 'position' || p.mode === 'time') throw new AppError(422, 'Este medio necesita una cantidad')
  if (p.mode !== 'once' && !p.next) throw new AppError(409, 'Ya estás al día')
  // La plataforma se hereda del registro anterior: casi siempre es la misma.
  const last = db.get(
    'select platform,device from events where user_id=? and work_id=? order by id desc limit 1',
    userId,
    workId,
  )
  return logEvent(db, userId, workId, {
    at: now(),
    platform: last?.platform,
    device: last?.device,
    ...(p.next && { season: p.next.season, number: p.next.number, label: p.next.title }),
    ...extra,
  })
}

export function restart(db: DB, userId: number, workId: number) {
  entryRow(db, userId, workId)
  db.run(
    "update entries set run=run+1, status='active', resume_url=null, updated_at=? where user_id=? and work_id=?",
    now(),
    userId,
    workId,
  )
}

/** Une dos fichas de la misma obra; se conserva `into`. */
export function mergeWorks(db: DB, userId: number, from: number, into: number) {
  if (from === into) throw new AppError(422, 'Es la misma ficha')
  db.tx(() => {
    const a = entryRow(db, userId, from),
      b = entryRow(db, userId, into)
    db.run('update events set work_id=?, run=min(run,?) where user_id=? and work_id=?', into, b.run, userId, from)
    db.run(
      'update entries set rating=coalesce(rating,?), notes=trim(notes||char(10)||?,char(10)), favorite=max(favorite,?), resume_url=coalesce(resume_url,?), saga=coalesce(saga,?), recommended_by=coalesce(recommended_by,?), tags=? where user_id=? and work_id=?',
      a.rating,
      a.notes,
      a.favorite,
      a.resume_url,
      a.saga,
      a.recommended_by,
      JSON.stringify([...new Set([...JSON.parse(b.tags), ...JSON.parse(a.tags)])]),
      userId,
      into,
    )
    db.run('update or ignore external_ids set work_id=? where work_id=?', into, from)
    db.run('update or ignore list_items set work_id=? where work_id=?', into, from)
    db.run("update shares set ref=? where kind='work' and ref=?", into, from)
    const g = kindOf(db, b.kind).group
    for (const x of db.all('select norm from aliases where work_id=?', from))
      db.run('insert or ignore into aliases values(?,?,?,1)', into, g, x.norm)
    db.run('delete from works where id=? and user_id=?', from, userId)
    resolveLabels(db, into)
    settle(db, userId, into, db.get('select 1 from events where work_id=?', into) != null)
  })
}

/** Eventos importados sin número (Netflix) lo obtienen al conocer los títulos de los episodios. */
export function resolveLabels(db: DB, workId: number) {
  const units = db.all('select season,number,title from units where work_id=? and title is not null', workId)
  if (!units.length) return
  for (const e of db.all(
    'select id,season,label from events where work_id=? and number is null and label is not null',
    workId,
  )) {
    const hits = units.filter(u => norm(u.title) === norm(e.label))
    const u = hits.find(h => h.season === e.season) ?? (hits.length === 1 ? hits[0] : null)
    if (u) db.run('update events set season=?, number=? where id=?', u.season, u.number, e.id)
  }
  // Títulos en otro idioma: si hay tantos distintos como episodios tiene la temporada, se numeran por fecha.
  for (const { season } of db.all(
    'select distinct season from events where work_id=? and number is null and label is not null',
    workId,
  )) {
    const ev = db.all(
        'select id,number,label from events where work_id=? and season=? order by at,id desc',
        workId,
        season,
      ),
      nums = units.filter(u => u.season === season).map(u => u.number)
    const labels = [...new Set(ev.map(e => e.label))]
    if (labels.length !== nums.length || ev.some(e => e.number != null)) continue
    for (const e of ev) db.run('update events set number=? where id=?', nums[labels.indexOf(e.label)], e.id)
  }
}

export function removeEntry(db: DB, userId: number, workId: number) {
  entryRow(db, userId, workId)
  db.tx(() => {
    db.run('delete from entries where user_id=? and work_id=?', userId, workId)
    db.run('delete from works where id=? and user_id=?', workId, userId)
  })
}

// ---------- Vistas ----------

/** Lugares guardados. Las fichas anteriores solo tenían el nombre. */
const placesOf = (row: Row) =>
  (JSON.parse(row.watch) as (Place | string)[]).map(p => (typeof p === 'string' ? { name: p } : p))

export function card(db: DB, row: Row, today?: string) {
  const last = db.get(
    'select platform from events where user_id=? and work_id=? and platform is not null order by id desc limit 1',
    row.user_id,
    row.work_id,
  )?.platform
  const stamp = (row.refreshed_at ?? row.created_at).slice(0, 19)
  return {
    id: row.work_id as number,
    kind: row.kind as string,
    title: row.title as string,
    originalTitle: row.original_title,
    year: row.year,
    creator: row.creator,
    cover: row.cover_url || row.cover_file ? `/api/covers/${row.work_id}?v=${stamp}` : null,
    backdrop: row.backdrop_url ? `/api/backdrops/${row.work_id}?v=${stamp}` : null,
    status: row.status as Status,
    rating: row.rating,
    favorite: !!row.favorite,
    tags: JSON.parse(row.tags),
    resumeUrl: row.resume_url as string | null,
    open: bestOpen(placesOf(row), { resume: row.resume_url, last, title: row.title }),
    saga: row.saga as string | null,
    run: row.run,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    ended: row.ended == null ? null : !!row.ended,
    runtime: row.runtime,
    progress: progressOf(db, row, today),
  }
}
export type Card = ReturnType<typeof card>

export const SELECT =
  'select e.*, w.*, e.created_at as added_at from entries e join works w on w.id=e.work_id where e.user_id=?'

export type Filter = {
  kind?: string
  status?: string
  q?: string
  tag?: string
  platform?: string
  favorite?: boolean
  sort?: string
  limit?: number
  offset?: number
}
function filtered(userId: number, f: Filter) {
  const w: string[] = [],
    p: (string | number)[] = [userId]
  if (f.kind) {
    w.push('w.kind=?')
    p.push(f.kind)
  }
  if (f.status) {
    w.push('e.status=?')
    p.push(f.status)
  }
  if (f.favorite) w.push('e.favorite=1')
  if (f.tag) {
    w.push('exists(select 1 from json_each(e.tags) where value=?)')
    p.push(f.tag)
  }
  if (f.platform) {
    w.push('exists(select 1 from events v where v.user_id=e.user_id and v.work_id=e.work_id and v.platform=?)')
    p.push(f.platform)
  }
  if (f.q) {
    w.push(
      "(exists(select 1 from aliases a where a.work_id=w.id and instr(a.norm,?)) or instr(lower(coalesce(w.creator,'')),lower(?)))",
    )
    p.push(norm(f.q), f.q)
  }
  const order =
    (
      {
        title: 'w.title collate nocase',
        rating: 'e.rating is null, e.rating desc',
        year: 'w.year is null, w.year desc',
        added: 'e.created_at desc',
        oldest: 'e.created_at',
        release: `coalesce((select min(u.air_date) from units u where u.work_id=w.id and u.season>0 and u.air_date>=date('now')),'9999'), w.title collate nocase`,
      } as Record<string, string>
    )[f.sort ?? ''] ?? 'e.updated_at desc'
  return { where: w.length ? ' and ' + w.join(' and ') : '', order, p }
}
export function library(db: DB, userId: number, f: Filter) {
  const { where, order, p } = filtered(userId, f)
  const total = db.get(
    `select count(*) n from entries e join works w on w.id=e.work_id where e.user_id=?${where}`,
    ...p,
  )!.n as number
  const rows = db.all(`${SELECT}${where} order by ${order}, w.id limit ? offset ?`, ...p, f.limit ?? 60, f.offset ?? 0)
  return { total, items: rows.map(r => card(db, r)) }
}
/** Solo los números, para seleccionar todo lo que cumple el filtro sin cargarlo. */
export function libraryIds(db: DB, userId: number, f: Filter, max: number) {
  const { where, order, p } = filtered(userId, f)
  return db
    .all(
      `select w.id from entries e join works w on w.id=e.work_id where e.user_id=?${where} order by ${order}, w.id limit ?`,
      ...p,
      max,
    )
    .map(r => r.id as number)
}

/** Lo que hacías este mismo día en otros años, una vez por obra. Los canales no: son ruido. */
const memories = (db: DB, userId: number, today: string) =>
  db
    .all(
      `select v.work_id w, max(v.day) day from events v join works w on w.id=v.work_id
      where v.user_id=? and substr(v.day,6)=? and v.day<? and w.kind<>'channel' group by v.work_id order by day desc limit 8`,
      userId,
      today.slice(5),
      today,
    )
    .map(r => ({ ...card(db, entryRow(db, userId, r.w), today), day: r.day as string }))
export function home(db: DB, userId: number) {
  const today = localDay(now(), tzOf(db, userId))
  const active = db
    .all(`${SELECT} and e.status='active' order by e.updated_at desc limit 400`, userId)
    .map(r => card(db, r, today))
  const upcoming = db.all(
    `select u.season,u.number,u.title as episode,min(u.air_date) as date,w.id,w.title,w.kind from units u join works w on w.id=u.work_id
    join entries e on e.work_id=w.id and e.user_id=? where e.status in ('active','planned') and u.air_date>=? and u.season>0 group by w.id order by date limit 12`,
    userId,
    today,
  )
  const planned = db
    .all(`${SELECT} and e.status='planned' order by e.created_at desc limit 12`, userId)
    .map(r => card(db, r, today))
  const going = active.filter(c => !c.progress.upToDate && c.kind !== 'channel')
  return {
    featured: featured(db, userId, going, today),
    // Inicio enseña veinte; el resto está en la biblioteca.
    continue: going.slice(0, 24),
    continueTotal: going.length,
    upToDate: active.filter(c => c.progress.upToDate && c.kind !== 'channel').length,
    upcoming,
    planned,
    pending: db.get('select count(*) n from captures where user_id=?', userId)!.n as number,
    suggested: db.get('select count(*) n from suggestions where user_id=?', userId)!.n as number,
    recent: history(db, userId, { limit: 6 }).items,
    memories: memories(db, userId, today),
    empty: !db.get('select 1 from entries where user_id=?', userId),
    start: start(db, userId),
  }
}
/** Qué ha probado un perfil nuevo. Pasado el primer mes ya no se ofrece. */
function start(db: DB, userId: number) {
  if (db.get('select created_at c from users where id=?', userId)!.c < new Date(Date.now() - 30 * 864e5).toISOString())
    return null
  const some = (sql: string) => !!db.get(sql, userId)
  return {
    added: some('select 1 from entries where user_id=?'),
    logged: some('select 1 from events where user_id=?'),
    imported: some(
      "select 1 from events where user_id=? and source in ('netflix','youtube','letterboxd','goodreads','myanimelist','trakt')",
    ),
    connected: some("select 1 from tokens where user_id=? and scope='app'"),
  }
}

export type Reason = 'last' | 'new' | 'ending' | 'idle' | 'planned' | 'active'
/**
 * Lo que conviene ver primero, no lo último agregado: donde te quedaste, episodios recién salidos,
 * lo que está por terminar, lo que dejaste olvidado y un pendiente que cambia cada día.
 */
export function featured(db: DB, userId: number, going: Card[], today: string) {
  const out: (Card & { reason: Reason; genres: string[]; summary: string | null })[] = [],
    ago = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10)
  const put = (reason: Reason, c?: Card) => {
    if (c && out.length < 6 && !out.some(x => x.id === c.id)) {
      const w = db.get('select summary, genres from works where id=?', c.id)!
      out.push({ ...c, reason, genres: JSON.parse(w.genres), summary: w.summary })
    }
  }
  // Una portada vacía no invita a nada: lo que no tiene imagen se queda en la fila de abajo.
  const art = going.filter(c => c.backdrop || c.cover),
    pool = art.length ? art : going
  const free = () => pool.filter(c => !out.some(x => x.id === c.id))
  put('last', pool[0])
  for (const c of free()
    .filter(c => c.progress.next?.date && c.progress.next.date >= ago(14))
    .sort((a, b) => b.progress.next!.date!.localeCompare(a.progress.next!.date!))
    .slice(0, 2))
    put('new', c)
  put(
    'ending',
    free()
      .filter(c => (c.progress.percent ?? 0) >= 80)
      .sort((a, b) => b.progress.percent! - a.progress.percent!)[0],
  )
  put(
    'idle',
    free()
      .filter(c => c.progress.seen && c.updatedAt.slice(0, 10) < ago(30))
      .sort((a, b) => b.progress.minutes - a.progress.minutes)[0],
  )
  const planned = db.all(
    `${SELECT} and e.status='planned' order by w.backdrop_url is null, w.cover_url is null, e.created_at limit 30`,
    userId,
  )
  if (planned.length) put('planned', card(db, planned[Math.floor(Date.parse(today) / 864e5) % planned.length], today))
  for (const c of free()) if (out.length < 5) put('active', c)
  return out
}

export function history(
  db: DB,
  userId: number,
  f: { before?: string; workId?: number; kind?: string; q?: string; limit?: number },
) {
  const w = ['v.user_id=?'],
    p: (string | number)[] = [userId]
  if (f.workId) {
    w.push('v.work_id=?')
    p.push(f.workId)
  } else w.push('v.at is not null')
  if (f.kind) {
    w.push('w.kind=?')
    p.push(f.kind)
  }
  if (f.q) {
    w.push(
      "(instr(lower(w.title),lower(?)) or instr(lower(coalesce(v.label,'')),lower(?)) or instr(lower(coalesce(v.note,'')),lower(?)))",
    )
    p.push(f.q, f.q, f.q)
  }
  if (f.before) {
    const [at, id] = f.before.split('_')
    // Lo que no tiene fecha va al final, así que también se recorre por página.
    if (at) {
      w.push(`(v.at<? or (v.at=? and v.id<?)${f.workId ? ' or v.at is null' : ''})`)
      p.push(at, at, Number(id) || 0)
    } else {
      w.push('v.at is null and v.id<?')
      p.push(Number(id) || 0)
    }
  }
  const limit = f.limit ?? 60
  const rows = db.all(
    `select v.*, w.title, w.kind, w.cover_url, w.cover_file, w.refreshed_at, w.created_at as wc from events v join works w on w.id=v.work_id where ${w.join(' and ')} order by ${f.workId ? 'v.at is null, ' : ''}v.at desc, v.id desc limit ?`,
    ...p,
    limit + 1,
  )
  const items = rows.slice(0, limit).map(e => ({
    id: e.id as number,
    workId: e.work_id as number,
    title: e.title as string,
    kind: e.kind as string,
    cover: e.cover_url || e.cover_file ? `/api/covers/${e.work_id}?v=${(e.refreshed_at ?? e.wc).slice(0, 19)}` : null,
    run: e.run,
    season: e.season,
    numberFrom: e.number_from,
    number: e.number,
    label: e.label,
    minutes: e.minutes,
    estimated: !!e.estimated,
    at: e.at as string | null,
    day: e.day as string | null,
    platform: e.platform,
    device: e.device,
    companions: e.companions,
    note: e.note,
    url: e.url,
    rating: e.rating as number | null,
    source: e.source,
  }))
  const last = items.at(-1)
  return { items, next: rows.length > limit && last ? `${last.at ?? ''}_${last.id}` : null }
}
export type HistoryItem = ReturnType<typeof history>['items'][number]

/** Cuánto falta para terminarla, con la duración real de cada parte cuando se conoce. Nulo si no se puede saber. */
export function minutesLeft(db: DB, row: Row) {
  const kind = kindOf(db, row.kind),
    p = progressOf(db, row),
    each = row.runtime ?? kind.minutes
  if (row.status === 'done' || kind.slug === 'channel' || kind.slug === 'podcast') return null
  if (kind.mode === 'once') return p.seen || !row.runtime ? null : (row.runtime as number)
  if (kind.mode === 'episodes') {
    const today = localDay(now(), tzOf(db, row.user_id)),
      units = db.all(
        'select season,number,runtime from units where work_id=? and season>0 and (air_date<=? or (air_date is null and ?))',
        row.work_id,
        today,
        row.ended ? 1 : 0,
      )
    const rest = units.filter(
      u => p.number == null || u.season > p.season! || (u.season === p.season && u.number > p.number),
    )
    return rest.length ? rest.reduce((s, u) => s + (u.runtime ?? each), 0) : null
  }
  return kind.mode !== 'time' && p.total && p.total > p.seen ? (p.total - p.seen) * each : null
}

export function workDetail(db: DB, userId: number, workId: number) {
  const r = entryRow(db, userId, workId)
  const cur = db.all(
    'select id,season,number_from,number from events where user_id=? and work_id=? and run=? and number is not null',
    userId,
    workId,
    r.run,
  )
  return {
    ...card(db, r, localDay(now(), tzOf(db, userId))),
    summary: r.summary,
    genres: JSON.parse(r.genres) as string[],
    links: JSON.parse(r.links) as { label: string; url: string }[],
    watch: placesOf(r).map(p => ({ ...p, search: p.url ? undefined : searchIn(p.name, r.title) })),
    related: relatedTo(db, userId, r),
    notes: r.notes as string,
    dropReason: r.drop_reason as string | null,
    recommendedBy: r.recommended_by as string | null,
    left: minutesLeft(db, r),
    lists: db.all(
      'select l.id,l.name from lists l join list_items i on i.list_id=l.id where i.work_id=? order by l.name collate nocase',
      workId,
    ) as { id: number; name: string }[],
    total: r.total as number | null,
    refreshedAt: r.refreshed_at,
    sources: db.all('select provider, external_id as externalId from external_ids where work_id=?', workId) as {
      provider: string
      externalId: string
    }[],
    units: db
      .all(
        'select season,number,title,runtime,air_date as airDate from units where work_id=? order by season,number',
        workId,
      )
      .map(u => ({
        ...(u as {
          season: number
          number: number
          title: string | null
          runtime: number | null
          airDate: string | null
        }),
        seen: cur.some(e => inEvent(e, u.season, u.number)),
        // El registro que se puede quitar con un toque: solo si es de este episodio y de ningún otro.
        eventId: (cur.find(
          e => (e.season ?? 1) === u.season && e.number === u.number && (e.number_from ?? e.number) === e.number,
        )?.id ?? null) as number | null,
      })),
    eventCount: db.get('select count(*) n from events where user_id=? and work_id=?', userId, workId)!.n as number,
  }
}
export type WorkDetail = ReturnType<typeof workDetail>

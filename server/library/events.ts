import { type DB, type Row, now } from '../core/db.ts'
import { type Kind, type Status, kindOf } from './kinds.ts'
import { localDay, norm, instantOf } from '../core/text.ts'
import { AppError, notFound } from '../core/errors.ts'
import { entryRow } from './works.ts'
import { progressOf, unitsIn } from './progress.ts'
import { tzOf } from '../core/config.ts'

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

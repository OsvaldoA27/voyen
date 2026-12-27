import { type DB, now } from '../core/db.ts'
import { type Status, kindOf } from './kinds.ts'
import { norm } from '../core/text.ts'
import { notFound } from '../core/errors.ts'
import type { Place } from '../sources/places.ts'
import type { Relation } from './groups.ts'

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

export function removeEntry(db: DB, userId: number, workId: number) {
  entryRow(db, userId, workId)
  db.tx(() => {
    db.run('delete from entries where user_id=? and work_id=?', userId, workId)
    db.run('delete from works where id=? and user_id=?', workId, userId)
  })
}

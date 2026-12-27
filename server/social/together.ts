import { randomUUID } from 'node:crypto'
import { type DB, type Row, now } from '../core/db.ts'
import { AppError, notFound } from '../core/errors.ts'
import { Item, addItem, findItem, itemOf } from '../sources/jobs.ts'
import { entryRow } from '../library/works.ts'
import { kindOf } from '../library/kinds.ts'
import { logEvent, type LogInput } from '../library/events.ts'
import type { Place } from '../sources/places.ts'
import { norm } from '../core/text.ts'

// Lo que se hace entre perfiles de la misma casa. Nadie lee la biblioteca de otra persona:
// solo se cruza lo que cada quien decidió compartir, y lo que llega de otro se puede quitar.

const settings = (u: Row) => JSON.parse(u.settings) as { shareHome?: string; togetherLog?: boolean }
const others = (db: DB, me: number, ids: number[]) =>
  [...new Set(ids)]
    .filter(x => x !== me)
    .map(x => {
      const u = db.get('select id,name,settings from users where id=?', x)
      if (!u) throw notFound('Ese perfil ya no existe')
      return u
    })

export type Wish = {
  title: string
  kind: string
  year: number | null
  cover: string | null
  minutes: number | null
  where: string[]
  summary: string | null
  who: string[]
  /** Mi ficha, si también la tengo. */
  workId: number | null
}
/** ¿Qué vemos hoy?: cruza los pendientes. Primero lo que quieren todos, y entre iguales lo que más lleva esperando. */
export function tonight(db: DB, me: number, ids: number[], f: { kind?: string; minutes?: number; platform?: string }) {
  const all = [db.get('select id,name,settings from users where id=?', me)!, ...others(db, me, ids)],
    open = all.filter(u => u.id === me || settings(u).shareHome === 'planned')
  const found: (Wish & { keys: string[]; since: string })[] = [],
    by = new Map<string, (typeof found)[number]>()
  const seen = (w: Row) =>
    open.some(u => {
      const mine = findItem(db, u.id, w.item)
      return mine && ['done', 'dropped'].includes(db.get('select status from entries where work_id=?', mine)?.status)
    })
  for (const u of open)
    for (const w of db.all(
      "select w.*,e.created_at since from entries e join works w on w.id=e.work_id where e.user_id=? and e.status='planned'",
      u.id,
    )) {
      const keys = [
        ...db.all('select provider p,external_id x from external_ids where work_id=?', w.id).map(x => `${x.p}:${x.x}`),
        `${w.kind}:${norm(w.title)}:${w.year ?? ''}`,
      ]
      let g = keys.map(k => by.get(k)).find(Boolean)
      if (!g) {
        g = {
          title: w.title,
          kind: w.kind,
          year: w.year,
          cover: null,
          minutes: w.runtime ?? null,
          where: (JSON.parse(w.watch) as (Place | string)[]).map(p => (typeof p === 'string' ? p : p.name)),
          summary: w.summary,
          who: [],
          workId: null,
          keys: [],
          since: w.since,
        }
        found.push(g)
      }
      if (!g.who.includes(u.name)) g.who.push(u.name)
      if (u.id === me) {
        g.workId = w.id
        g.cover = w.cover_url || w.cover_file ? `/api/covers/${w.id}` : null
      } else g.cover ??= /^https?:/i.test(w.cover_url ?? '') ? w.cover_url : null
      if (w.since < g.since) g.since = w.since
      for (const k of keys) {
        g.keys.push(k)
        by.set(k, g)
      }
    }
  const items = found
    .filter(
      g =>
        (!f.kind || g.kind === f.kind) &&
        (!f.minutes || (g.minutes != null && g.minutes <= f.minutes)) &&
        (!f.platform || g.where.some(p => p.toLowerCase() === f.platform!.toLowerCase())),
    )
    .sort((a, b) => b.who.length - a.who.length || a.since.localeCompare(b.since))
    .slice(0, 60)
    // Si alguien ya la vio, no es algo que "les falte" a todos.
    .filter(
      g =>
        open.length < 2 ||
        !seen({
          item: {
            kind: g.kind,
            title: g.title,
            year: g.year,
            ids: g.keys.map(k => ({
              provider: k.slice(0, k.indexOf(':')),
              externalId: k.slice(k.indexOf(':') + 1),
            })),
          },
        }),
    )
  return {
    people: all.length,
    closed: all.filter(u => !open.includes(u)).map(u => u.name as string),
    platforms: [...new Set(found.flatMap(g => g.where))].sort(),
    items: items.map(({ keys, since, ...g }): Wish => g),
  }
}

/**
 * Lo vimos juntos: anota en mi diario y en el de los demás. Cada registro es de su dueño, que puede corregirlo o borrarlo.
 * La clave `together:<quien anota>:` los une: solo esa persona, y recién hecho, puede quitarlo de todos.
 */
export function logTogether(db: DB, me: number, workId: number, i: LogInput, ids: number[]) {
  return db.tx(() => {
    const work = entryRow(db, me, workId),
      list = others(db, me, ids)
    const no = list.filter(u => settings(u).togetherLog === false)
    if (no.length) throw new AppError(403, `${no[0].name} no permite que otros anoten en su diario`)
    const names = [db.get('select name from users where id=?', me)!.name as string, ...list.map(u => u.name as string)],
      extra = i.companions?.trim()
    const withWho = (own: string) => [...names.filter(n => n !== own), ...(extra ? [extra] : [])].join(', ')
    const key = `together:${me}:${randomUUID()}`,
      mine = logEvent(db, me, workId, { ...i, companions: withWho(names[0]), dedupeKey: key })
    const item = itemOf(db, workId),
      event = db.get('select season,number_from,number,label,minutes,estimated from events where id=?', mine.id)!
    for (const u of list) {
      const { id } = addItem(db, u.id, item, 'active')
      const theirs = kindOf(db, entryRow(db, u.id, id).kind)
      if (theirs.mode !== kindOf(db, work.kind).mode) continue
      logEvent(db, u.id, id, {
        ...i,
        season: event.season,
        numberFrom: event.number_from,
        number: event.number,
        label: event.label,
        minutes: event.estimated ? null : event.minutes,
        companions: withWho(u.name),
        // La nota y la calificación son de quien las escribe.
        note: null,
        rating: null,
        url: null,
        source: 'together',
        dedupeKey: key,
      })
    }
    return mine
  })
}

// ---------- Recomendar a otro perfil ----------

export function suggest(db: DB, me: number, workId: number, ids: number[], note: string) {
  entryRow(db, me, workId)
  const from = db.get('select name from users where id=?', me)!.name,
    item = itemOf(db, workId)
  let sent = 0
  for (const u of others(db, me, ids)) {
    if (db.get('select count(*) n from suggestions where user_id=?', u.id)!.n >= 100)
      throw new AppError(409, `${u.name} tiene demasiadas recomendaciones sin ver`)
    const again = db
      .all('select id,item from suggestions where user_id=? and from_name=?', u.id, from)
      .some(s => JSON.parse(s.item).title === item.title && JSON.parse(s.item).kind === item.kind)
    if (again) continue
    db.run(
      'insert into suggestions(user_id,from_name,item,note,created_at) values(?,?,?,?,?)',
      u.id,
      from,
      JSON.stringify(item),
      note,
      now(),
    )
    sent++
  }
  return sent
}
export const suggestions = (db: DB, me: number) =>
  db.all('select * from suggestions where user_id=? order by id desc', me).map(s => {
    const item = JSON.parse(s.item) as Item
    return {
      id: s.id as number,
      from: s.from_name as string,
      note: s.note as string,
      kind: item.kind,
      title: item.title,
      year: item.year ?? null,
      coverUrl: item.coverUrl ?? null,
      summary: item.summary ?? null,
      workId: findItem(db, me, item) ?? null,
    }
  })
export function answer(db: DB, me: number, id: number, action: 'planned' | 'done' | 'no') {
  return db.tx(() => {
    const s = db.get('select * from suggestions where id=? and user_id=?', id, me)
    if (!s) throw notFound('Esa recomendación ya no está')
    db.run('delete from suggestions where id=?', id)
    if (action === 'no') return { workId: null }
    return { workId: take(db, me, Item.parse(JSON.parse(s.item)), action, s.from_name) }
  })
}
/** Agrega una obra que viene de otra persona, como pendiente o como ya vista sin inventarle fecha. */
export function take(db: DB, me: number, item: Item, action: 'planned' | 'done', by?: string) {
  const { id } = addItem(db, me, item, 'planned', by)
  if (action === 'planned') return id
  const row = entryRow(db, me, id),
    mode = kindOf(db, row.kind).mode
  if (db.get('select 1 from events where work_id=? and user_id=?', id, me)) return id
  if (mode === 'once') logEvent(db, me, id, { at: null })
  else if ((mode === 'count' || mode === 'position') && row.total)
    logEvent(db, me, id, { at: null, numberFrom: 1, number: row.total })
  // Sin saber cuántas partes tiene, lo único cierto es que ya terminó.
  db.run("update entries set status='done', updated_at=? where user_id=? and work_id=?", now(), me, id)
  return id
}

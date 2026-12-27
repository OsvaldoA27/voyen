import type { DB, Row } from '../core/db.ts'
import { placeOf, placeName, type Place } from '../sources/places.ts'
import { type CaptureInput, type Episode, findExact, placer } from './capture.ts'
import { kindOf } from './kinds.ts'
import { entryRow } from './works.ts'

/** La página de la obra entera se guarda junto a las de sus episodios, en una temporada que no existe. */
const SHOW = -1
type Listed = { title: string; kind: string; platform?: string | null; url: string; season?: number | null }

/**
 * Guarda a dónde lleva cada episodio que enseña la lista de un sitio. Ninguna fuente libre lo sabe; el sitio sí.
 * Solo de obras que ya tienes: mirar una serie no la agrega.
 */
export function savePages(db: DB, userId: number, c: Listed & { episodes: (Episode & { url: string })[] }) {
  const ids = findExact(db, userId, c as CaptureInput)
  if (ids.length !== 1) return 0
  const id = ids[0],
    { host, origin, pathname } = new URL(c.url),
    name = placeOf(c.url)?.name ?? placeName(c.platform || host.replace(/^www\./, '')),
    place = placer(db, userId, id),
    byEpisode = kindOf(db, entryRow(db, userId, id).kind).mode === 'episodes'
  const put = (season: number, number: number, url: string) =>
    db.run(
      'insert into pages(work_id,season,number,name,url) values(?,?,?,?,?) on conflict do update set url=excluded.url',
      id,
      season,
      number,
      name,
      url,
    )
  let saved = 0
  db.tx(() => {
    put(SHOW, 0, origin + pathname)
    for (const e of c.episodes) {
      const u = new URL(e.url)
      // Un enlace a otro sitio no es un episodio de este.
      if (u.host !== host) continue
      const season = e.season ?? c.season ?? 1
      // Donde cada temporada es su propia ficha, sus episodios están en la primera.
      put(byEpisode ? season : 1, place(season, e.number), u.origin + u.pathname)
      saved++
    }
  })
  return saved
}

/** Dónde está la obra entera, según los sitios donde la abriste. */
export const showPages = (db: DB, workId: number) =>
  db.all('select name,url from pages where work_id=? and season=?', workId, SHOW) as Place[]

/** La página exacta de cada episodio. Lo que abriste para verlo pesa más que lo que decía una lista: va al final. */
export function episodePages(db: DB, userId: number, workId: number, only?: { season: number; number: number }) {
  const listed = db.all(
      `select season,number,name,url from pages where work_id=? and season<>?${only ? ' and season=? and number=?' : ''}`,
      workId,
      SHOW,
      ...(only ? [only.season, only.number] : []),
    ),
    opened: Row[] = only
      ? []
      : db.all(
          'select season,number,url from events where user_id=? and work_id=? and url is not null and number is not null and number_from is null order by id',
          userId,
          workId,
        )
  return [
    ...listed,
    ...opened
      .filter(e => /^https?:/.test(e.url) && URL.canParse(e.url))
      .map((e): Row => ({ ...e, name: placeOf(e.url)?.name ?? new URL(e.url).hostname.replace(/^www\./, '') })),
  ].map(p => ({
    season: (p.season ?? 1) as number,
    number: p.number as number,
    name: p.name as string,
    url: p.url as string,
  }))
}

/** La página del que sigue, en el servicio donde vas o en el único que se conoce. */
export function nextPage(
  db: DB,
  row: Row,
  next: { season?: number | null; number: number | null } | null,
  last?: string,
) {
  if (next?.number == null) return null
  const all = episodePages(db, row.user_id, row.work_id, { season: next.season ?? 1, number: next.number }),
    mine = last && placeName(last),
    p = mine ? all.find(p => p.name === mine) : all[0]
  return p ? { name: p.name, url: p.url } : null
}

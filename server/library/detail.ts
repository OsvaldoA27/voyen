import { type DB, now } from '../core/db.ts'
import { localDay } from '../core/text.ts'
import { openIn, placeOf, searchIn } from '../sources/places.ts'
import { relatedTo } from './groups.ts'
import { entryRow } from './works.ts'
import { inEvent, minutesLeft } from './progress.ts'
import { card, placesOf } from './card.ts'
import { tzOf } from '../core/config.ts'

export function workDetail(db: DB, userId: number, workId: number) {
  const r = entryRow(db, userId, workId)
  const cur = db.all(
    'select id,season,number_from,number from events where user_id=? and work_id=? and run=? and number is not null',
    userId,
    workId,
    r.run,
  )
  // La dirección exacta de un episodio solo la sabe quien ya lo abrió: la guarda la extensión al anotarlo.
  const pages = db.all(
    'select season,number,url from events where user_id=? and work_id=? and url is not null and number is not null and number_from is null order by id',
    userId,
    workId,
  )
  const last = db.get(
    'select platform from events where user_id=? and work_id=? and platform is not null order by id desc limit 1',
    userId,
    workId,
  )?.platform
  return {
    ...card(db, r, localDay(now(), tzOf(db, userId))),
    summary: r.summary,
    genres: JSON.parse(r.genres) as string[],
    links: JSON.parse(r.links) as { label: string; url: string }[],
    watch: placesOf(r).map(p => ({ ...p, search: p.url ? undefined : searchIn(p.name, r.title) })),
    openIn: openIn(placesOf(r), { last, title: r.title }),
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
        pages: pages
          .filter(
            e => (e.season ?? 1) === u.season && e.number === u.number && /^https?:/.test(e.url) && URL.canParse(e.url),
          )
          .map(e => ({
            name: placeOf(e.url)?.name ?? new URL(e.url).hostname.replace(/^www\./, ''),
            url: e.url as string,
          })),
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

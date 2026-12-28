import { type DB, now } from '../core/db.ts'
import { localDay } from '../core/text.ts'
import { openIn, searchIn } from '../sources/places.ts'
import { relatedTo } from './groups.ts'
import { entryRow } from './works.ts'
import { inEvent, minutesLeft } from './progress.ts'
import { allPlaces, card, placesOf } from './card.ts'
import { episodePages } from './pages.ts'
import { tzOf } from '../core/config.ts'

export function workDetail(db: DB, userId: number, workId: number) {
  const r = entryRow(db, userId, workId)
  const cur = db.all(
    'select id,season,number_from,number from events where user_id=? and work_id=? and run=? and number is not null',
    userId,
    workId,
    r.run,
  )
  const pages = episodePages(db, userId, workId)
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
    openIn: openIn(allPlaces(db, r), { last, title: r.title }),
    related: relatedTo(db, userId, r),
    notes: r.notes as string,
    review: r.review as string,
    reviewSpoiler: !!r.review_spoiler,
    hidden: !!r.hidden,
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
          .filter(p => p.season === u.season && p.number === u.number)
          .map(({ name, url }) => ({ name, url })),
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

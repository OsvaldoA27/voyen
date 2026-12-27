import { type DB, now } from './db.ts'
import { tzOf } from './library.ts'
import { localDay } from './text.ts'

export function stats(db: DB, userId: number, year?: number) {
  const span = year ? ' and v.day between ? and ?' : '',
    p = year ? [userId, `${year}-01-01`, `${year}-12-31`] : [userId]
  const q = (sql: string) => db.all(sql.replace('$W', `v.user_id=?${span}`), ...p)
  const N =
    'sum(case when v.number is null or v.number_from is null then 1 else max(1, cast(v.number as int)-cast(v.number_from as int)+1) end)'
  const today = localDay(now(), tzOf(db, userId))
  const byKind = q(
    `select w.kind, sum(v.minutes) minutes, ${N} units, count(distinct v.work_id) works from events v join works w on w.id=v.work_id where $W group by w.kind order by minutes desc`,
  )
  const days = q(
    'select v.day, sum(v.minutes) minutes, count(*) n from events v where $W and v.day is not null group by v.day order by v.day',
  )
  const platforms = q(
    'select v.platform, sum(v.minutes) minutes, count(*) n from events v where $W and v.platform is not null group by v.platform order by minutes desc limit 12',
  )
  const companions = q(
    'select v.companions, sum(v.minutes) minutes, count(*) n from events v where $W and v.companions is not null group by v.companions order by minutes desc limit 6',
  )
  const weekday = q(
    "select cast(strftime('%w',v.day) as int) d, sum(v.minutes) minutes from events v where $W and v.day is not null group by 1",
  )
  const top = q(
    'select w.id, w.title, w.kind, sum(v.minutes) minutes, count(*) n from events v join works w on w.id=v.work_id where $W group by w.id order by minutes desc limit 8',
  )
  const dropped = db.all(
    "select coalesce(nullif(drop_reason,''),'') reason, count(*) n from entries where user_id=? and status='dropped' group by 1 order by n desc",
    userId,
  )
  const ratings = db.all(
    'select rating, count(*) n from entries where user_id=? and rating is not null group by rating order by rating',
    userId,
  )
  const status = db.all('select status, count(*) n from entries where user_id=? group by status', userId)
  const stale = db.all(
    "select w.id, w.title, w.kind, e.created_at as since from entries e join works w on w.id=e.work_id where e.user_id=? and e.status='planned' order by e.created_at limit 5",
    userId,
  )
  const est = q(
    'select sum(case when v.estimated=1 then v.minutes else 0 end) e, sum(v.minutes) t from events v where $W',
  )[0]

  // Rachas de días seguidos con algún registro.
  let best = 0,
    run = 0,
    prev = ''
  for (const { day } of days) {
    run = prev && Date.parse(day) - Date.parse(prev) === 864e5 ? run + 1 : 1
    best = Math.max(best, run)
    prev = day
  }
  const gap = prev ? (Date.parse(today) - Date.parse(prev)) / 864e5 : 99

  // Costo por hora: lo que pagas al mes entre las horas vistas en los últimos 30 días.
  const since = new Date(Date.parse(today) - 29 * 864e5).toISOString().slice(0, 10)
  const subs = db.all('select * from subscriptions where user_id=? order by platform', userId).map(s => {
    const m = db.get(
      'select coalesce(sum(minutes),0) m from events where user_id=? and platform=? collate nocase and day>=?',
      userId,
      s.platform,
      since,
    )!.m as number
    return {
      id: s.id,
      platform: s.platform,
      price: s.price,
      currency: s.currency,
      minutes: m,
      perHour: m >= 1 ? s.price / (m / 60) : null,
    }
  })
  const years = db
    .all(
      'select distinct cast(substr(day,1,4) as int) y from events where user_id=? and day is not null order by y desc',
      userId,
    )
    .map(r => r.y as number)
  return {
    year: year ?? null,
    years,
    minutes: est.t ?? 0,
    estimatedShare: est.t ? est.e / est.t : 0,
    events: days.reduce((s, d) => s + d.n, 0),
    activeDays: days.length,
    streak: { current: gap <= 1 ? run : 0, best },
    byKind,
    days,
    weekday,
    platforms,
    companions,
    top,
    dropped,
    ratings,
    status,
    stale,
    subscriptions: subs,
    finished: db.get("select count(*) n from entries where user_id=? and status='done'", userId)!.n,
  }
}

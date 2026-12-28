import { type DB, now } from '../core/db.ts'
import { tzOf } from '../core/config.ts'
import { localDay } from '../core/text.ts'
import { taste } from './taste.ts'

/** `visible` deja fuera lo oculto: es para lo que otra persona va a leer. */
export function stats(db: DB, userId: number, year?: number, visible = false) {
  const span = year ? ' and v.day between ? and ?' : '',
    p = year ? [userId, `${year}-01-01`, `${year}-12-31`] : [userId]
  const shown = visible
    ? ' and not exists(select 1 from entries h where h.user_id=v.user_id and h.work_id=v.work_id and h.hidden=1)'
    : ''
  const q = (sql: string) => db.all(sql.replace('$W', `v.user_id=?${span}${shown}`), ...p)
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
  const recommended = db.all(
    'select recommended_by name, count(*) n, avg(rating) rating from entries where user_id=? and recommended_by is not null group by recommended_by order by rating is null, rating desc, n desc limit 8',
    userId,
  )
  const est = q(
    'select sum(case when v.estimated=1 then v.minutes else 0 end) e, sum(v.minutes) t from events v where $W',
  )[0]

  // El año anterior hasta la misma fecha: comparar medio año con uno entero siempre daría menos.
  const before = year
    ? (db.get(
        'select coalesce(sum(minutes),0) m from events where user_id=? and day between ? and ?',
        userId,
        `${year - 1}-01-01`,
        `${year - 1}-${String(year) === today.slice(0, 4) ? today.slice(5) : '12-31'}`,
      )!.m as number)
    : null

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
  // Metas del año: obras terminadas, contadas por el último registro que tienen en ese año.
  const y0 = year ?? +today.slice(0, 4),
    wanted = (JSON.parse(db.get('select settings from users where id=?', userId)!.settings).goals ?? {}) as Record<
      string,
      number
    >,
    // Lo que debería llevar a estas alturas para llegar justo.
    part =
      y0 < +today.slice(0, 4)
        ? 1
        : y0 > +today.slice(0, 4)
          ? 0
          : (Date.parse(today) - Date.parse(`${y0}-01-01`) + 864e5) /
            (Date.parse(`${y0 + 1}-01-01`) - Date.parse(`${y0}-01-01`))
  const goals = Object.entries(wanted).map(([kind, target]) => {
    const done = db.get(
      `select count(*) n from (select v.work_id from events v join works w on w.id=v.work_id join entries e on e.work_id=v.work_id
      where v.user_id=? and w.kind=? and e.status='done' and v.day is not null group by v.work_id having max(v.day) between ? and ?)`,
      userId,
      kind,
      `${y0}-01-01`,
      `${y0}-12-31`,
    )!.n as number
    return { kind, target, done, expected: Math.round(target * part) }
  })
  return {
    goals,
    year: year ?? null,
    years,
    minutes: est.t ?? 0,
    before,
    estimatedShare: est.t ? est.e / est.t : 0,
    events: days.reduce((s, d) => s + d.n, 0),
    activeDays: days.length,
    streak: { current: gap <= 1 ? run : 0, best },
    byKind,
    days,
    weekday,
    platforms,
    companions,
    taste: year ? taste(db, userId, `${year}-01-01`, `${year}-12-31`) : taste(db, userId),
    top,
    dropped,
    ratings,
    recommended,
    status,
    stale,
    subscriptions: subs,
    finished: db.get("select count(*) n from entries where user_id=? and status='done'", userId)!.n,
  }
}

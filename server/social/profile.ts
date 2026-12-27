import { join } from 'node:path'
import { z } from 'zod'
import { type DB, type Row } from '../core/db.ts'
import { AppError, notFound } from '../core/errors.ts'
import { norm } from '../core/text.ts'
import { SELECT, card } from '../library/card.ts'
import { Item, artFile } from '../sources/jobs.ts'
import { Day, KindSlug, YearFigures, drawCard, publicItem, yearFigures } from './shares.ts'

/** Lo que una persona puede enseñar en su página. Cada apartado se enciende aparte. */
export const SECTIONS = ['favorites', 'now', 'reviews', 'history', 'ratings', 'planned', 'lists', 'numbers'] as const
export type Section = (typeof SECTIONS)[number]
/** La dirección de la página. No es el usuario con el que se entra: ese no se enseña. */
const Handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, 'La dirección lleva de 3 a 30 letras, números o guiones')
const Link = z.object({
  label: z.string().trim().min(1).max(40),
  url: z
    .string()
    .trim()
    .max(500)
    .refine(u => /^https?:\/\//i.test(u) && URL.canParse(u), 'Debe empezar con http:// o https://'),
})
export const ProfileInput = z.object({
  handle: Handle,
  live: z.boolean(),
  bio: z.string().trim().max(300).default(''),
  links: z.array(Link).max(10).default([]),
  sections: z.array(z.enum(SECTIONS)).max(SECTIONS.length).default([]),
  /** Dejar que los buscadores la encuentren. */
  index: z.boolean().default(false),
})
export type ProfileInput = z.output<typeof ProfileInput>

/** Obras por página. Cada visita la arma y quien sigue la guarda: sin tope, una sola detendría a los demás. */
const WORKS = 3000
/** Letras de reseñas por página, por lo mismo. */
const LETTERS = 300_000
const n = z.number().int()
const Place = z.object({ season: z.number().nullable(), number: z.number().nullable() })
/** Lo que sale a internet. Se arma campo por campo, y así mismo se revisa lo que llega de otro Voyen. */
export const PublicProfile = z.object({
  app: z.literal('voyen'),
  profile: z.literal(1),
  handle: Handle,
  name: z.string().max(60),
  color: n.min(0).max(100),
  bio: z.string().max(300),
  links: z.array(Link).max(10),
  index: z.boolean(),
  /** Cada obra una sola vez; los apartados la nombran por su número. */
  works: z
    .array(
      Item.omit({ summary: true }).extend({
        kind: KindSlug,
        n,
        cover: z.boolean(),
        rating: z.number().min(0).max(5).nullable(),
      }),
    )
    .max(WORKS),
  favorites: z.array(n).max(100),
  now: z.array(Place.extend({ n, seen: z.number(), total: z.number().nullable() })).max(100),
  reviews: z
    .array(z.object({ n, text: z.string().max(10000), spoiler: z.boolean(), day: Day.or(z.literal('')) }))
    .max(500),
  history: z.array(Place.extend({ n, day: Day, from: z.number().nullable() })).max(200),
  ratings: z.array(n).max(5000),
  planned: z.array(n).max(2000),
  lists: z
    .array(z.object({ name: z.string().max(120), description: z.string().max(2000), items: z.array(n).max(1000) }))
    .max(100),
  numbers: YearFigures.extend({ year: n }).nullable(),
})
export type PublicProfile = z.output<typeof PublicProfile>

type Options = Omit<ProfileInput, 'handle' | 'live'>
const DEFAULTS: Options = { bio: '', links: [], sections: ['favorites', 'now', 'reviews'], index: false }
const optionsOf = (r?: Row): Options => ({ ...DEFAULTS, ...JSON.parse(r?.options ?? '{}') })

/** Lo que se edita en Ajustes. Mientras no se guarde, solo es una propuesta. */
export function myProfile(db: DB, me: number) {
  const r = db.get('select * from public_profiles where user_id=?', me),
    name = db.get('select name from users where id=?', me)!.name as string
  let handle: string = r?.handle ?? ''
  if (!r) {
    const base = norm(name)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24)
      .replace(/-$/, '')
    handle = base.length < 3 ? `voyen-${me}` : base
    for (let i = 2; db.get('select 1 from public_profiles where handle=?', handle); i++) handle = `${base}-${i}`
  }
  return { handle, live: !!r?.live, ...optionsOf(r) }
}
export type MyProfile = ReturnType<typeof myProfile>
export function saveProfile(db: DB, me: number, { handle, live, ...options }: ProfileInput) {
  if (db.get('select 1 from public_profiles where handle=? and user_id<>?', handle, me))
    throw new AppError(409, 'Esa dirección ya la usa otra persona')
  db.run(
    `insert into public_profiles(user_id,handle,live,options) values(?,?,?,?)
    on conflict(user_id) do update set handle=excluded.handle,live=excluded.live,options=excluded.options`,
    me,
    handle,
    +live,
    JSON.stringify(options),
  )
}

const find = (db: DB, handle: string) => {
  const r = db.get(
    `select p.*,u.name,u.color,u.settings from public_profiles p join users u on u.id=p.user_id
    where p.handle=? and p.live=1 and u.role<>'child'`,
    handle,
  )
  if (!r) throw notFound('Esta página no existe')
  return r
}

export const isIndexed = (db: DB, handle: string) =>
  optionsOf(db.get('select options from public_profiles where handle=? and live=1', handle)).index
/** Todo lo que se ve, según los apartados encendidos. Lo marcado como oculto no aparece en ninguno. */
export function publicProfile(db: DB, handle: string, full = false): PublicProfile {
  const p = find(db, handle),
    me = p.user_id as number,
    o = optionsOf(p),
    on = (s: Section) => o.sections.includes(s),
    used = new Set<number>(),
    use = (id: number) => (used.has(id) || used.size < WORKS) && (used.add(id), true),
    ids = (s: Section, where: string, max: number) =>
      on(s)
        ? db
            .all(`select work_id w from entries where user_id=? and hidden=0 and ${where} limit ${max}`, me)
            .flatMap(r => (use(r.w) ? [r.w as number] : []))
        : []
  let letters = 0
  const favorites = ids('favorites', 'favorite=1 order by rating desc nulls last,updated_at desc', 12),
    ratings = ids('ratings', 'rating is not null order by rating desc,updated_at desc', full ? 5000 : 24),
    planned = ids('planned', "status='planned' order by created_at desc", full ? 2000 : 12),
    now = on('now')
      ? db.all(`${SELECT} and e.status='active' and e.hidden=0 order by e.updated_at desc limit 12`, me).flatMap(r => {
          const { season, number, seen, total } = card(db, r).progress
          return use(r.work_id)
            ? [{ n: r.work_id as number, season: season ?? null, number: number ?? null, seen, total: total ?? null }]
            : []
        })
      : [],
    reviews = on('reviews')
      ? db
          .all(
            "select work_id w,review,review_spoiler s,reviewed_at at from entries where user_id=? and hidden=0 and review<>'' order by reviewed_at desc limit 200",
            me,
          )
          .filter(r => (letters += r.review.length) <= LETTERS && use(r.w))
          .map(r => ({
            n: r.w as number,
            text: r.review as string,
            spoiler: !!r.s,
            day: Day.safeParse((r.at ?? '').slice(0, 10)).data ?? '',
          }))
      : [],
    // Un día y no una hora: a qué hora ves algo no le toca saberlo a nadie.
    history = on('history')
      ? db
          .all(
            `select v.work_id w,v.day,v.season,min(coalesce(v.number_from,v.number)) a,max(v.number) b from events v
            join entries e on e.user_id=v.user_id and e.work_id=v.work_id
            where v.user_id=? and v.day is not null and e.hidden=0 group by v.work_id,v.day,v.season order by v.day desc,max(v.id) desc limit ?`,
            me,
            full ? 100 : 30,
          )
          .filter(r => Day.safeParse(r.day).success && use(r.w))
          .map(r => ({ n: r.w as number, day: r.day as string, season: r.season, from: r.a, number: r.b }))
      : [],
    lists = on('lists')
      ? db
          .all(
            'select id,name,description from lists where user_id=? and public=1 order by updated_at desc limit 50',
            me,
          )
          .map(l => ({
            name: l.name,
            description: l.description,
            items: db
              .all(
                'select i.work_id w from list_items i join entries e on e.work_id=i.work_id where i.list_id=? and e.user_id=? and e.hidden=0 order by i.position limit 1000',
                l.id,
                me,
              )
              .flatMap(r => (use(r.w) ? [r.w as number] : [])),
          }))
      : [],
    year = new Date().getUTCFullYear()
  return {
    app: 'voyen',
    profile: 1,
    handle: p.handle,
    name: p.name,
    color: p.color,
    bio: o.bio,
    links: o.links,
    index: o.index,
    works: [...used].map(id => {
      const { summary, ...i } = publicItem(db, id),
        w = db.get(
          'select w.cover_url,w.cover_file,e.rating from works w join entries e on e.work_id=w.id where w.id=? and e.user_id=?',
          id,
          me,
        )!
      return { ...i, n: id, cover: !!(w.cover_url || w.cover_file), rating: on('ratings') ? w.rating : null }
    }),
    favorites,
    now,
    reviews,
    history,
    ratings,
    planned,
    lists,
    numbers: on('numbers') ? { year, ...yearFigures(db, me, year) } : null,
  }
}
export async function profileCover(db: DB, dataDir: string, handle: string, workId: number) {
  // La misma regla que la página, para una sola obra: armar la página entera por cada portada sería muy caro.
  const p = find(db, handle),
    RULE: Record<Exclude<Section, 'numbers'>, string> = {
      favorites: 'e.favorite=1',
      now: "e.status='active'",
      reviews: "e.review<>''",
      history: 'exists(select 1 from events v where v.user_id=e.user_id and v.work_id=e.work_id and v.day is not null)',
      ratings: 'e.rating is not null',
      planned: "e.status='planned'",
      lists:
        'exists(select 1 from list_items i join lists l on l.id=i.list_id where i.work_id=e.work_id and l.user_id=e.user_id and l.public=1)',
    },
    rules = optionsOf(p).sections.flatMap(s => (s === 'numbers' ? [] : [RULE[s]]))
  if (
    !rules.length ||
    !db.get(
      `select 1 from entries e where e.user_id=? and e.work_id=? and e.hidden=0 and (${rules.join(' or ')})`,
      p.user_id,
      workId,
    )
  )
    throw notFound()
  return artFile(db, join(dataDir, 'covers'), workId, 'cover')
}
export function profileCard(db: DB, dataDir: string, handle: string) {
  const d = publicProfile(db, handle)
  return drawCard(db, dataDir, [
    ...new Set([...d.favorites, ...d.now.map(x => x.n), ...d.reviews.map(x => x.n), ...d.works.map(w => w.n)]),
  ])
}

// ---------- Canal Atom: seguir la página desde cualquier lector ----------

const xml = (s: string) =>
  s.replace(/[^\t\n\r\x20-\uffff]|[\ufffe\uffff]/g, '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`)
export function profileFeed(db: DB, handle: string, origin: string) {
  const d = publicProfile(db, handle),
    en = JSON.parse(find(db, handle).settings).lang === 'en',
    url = `${origin}/u/${d.handle}`,
    title = new Map(d.works.map(w => [w.n, w.year ? `${w.title} (${w.year})` : w.title])),
    at = (day: string) => `${/^\d{4}-\d\d-\d\d$/.test(day) ? day : '1970-01-01'}T12:00:00Z`,
    where = (h: { season: number | null; from: number | null; number: number | null }) =>
      h.number == null
        ? ''
        : ` ${h.season ? `${en ? 'S' : 'T'}${h.season} ` : ''}${h.from != null && h.from !== h.number ? `${h.from}-` : ''}${h.number}`
  const items = [
    ...d.reviews.map(r => ({
      id: `review-${r.n}`,
      day: r.day,
      title: `${en ? 'Review' : 'Reseña'}: ${title.get(r.n)}`,
      text: r.spoiler ? (en ? 'It has spoilers. Read it on the page.' : 'Tiene spoilers. Léela en la página.') : r.text,
    })),
    ...d.history.map(h => ({
      id: `log-${h.n}-${h.day}-${h.season ?? 0}`,
      day: h.day,
      title: `${title.get(h.n)}${where(h)}`,
      text: '',
    })),
  ]
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 50)
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<id>${xml(url)}</id>
<title>${xml(d.name)} · Voyen</title>
<updated>${at(items[0]?.day ?? '')}</updated>
<author><name>${xml(d.name)}</name></author>
<link href="${xml(url)}" />
<link rel="self" href="${xml(`${origin}/api/public/u/${d.handle}/feed.xml`)}" />
${items
  .map(
    i => `<entry>
<id>${xml(`${url}#${i.id}`)}</id>
<title>${xml(i.title)}</title>
<updated>${at(i.day)}</updated>
<link href="${xml(url)}" />
<content>${xml(i.text)}</content>
</entry>`,
  )
  .join('\n')}
</feed>`
}

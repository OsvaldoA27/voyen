// Llena una carpeta de datos aparte con obras reales y un año de historial inventado.
// Uso: DATA_DIR=data-demo node scripts/demo.ts
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { openDb } from '../server/core/db.ts'
import { hashPassword } from '../server/core/auth.ts'
import { capture } from '../server/library/capture.ts'
import { fetchDetails } from '../server/sources/jobs.ts'
import { ensureEntry, saveWork } from '../server/library/works.ts'
import { logEvent, type LogInput } from '../server/library/events.ts'
import { workDetail } from '../server/library/detail.ts'
import { patient } from '../server/core/net.ts'
import { family } from './demo-family.ts'
import { musicDemo } from './demo-music.ts'
import { norm } from '../server/core/text.ts'
import { searchAll } from '../server/sources/providers.ts'

const dir = process.env.DATA_DIR
if (!dir || dir === 'data') throw new Error('Define DATA_DIR con una carpeta distinta a data')
const file = join(dir, 'voyen.db')
if (existsSync(file)) throw new Error(`Ya existe ${file}. Bórralo para volver a crear la demo`)
const db = openDb(file),
  c = { region: 'MX', lang: 'es' as const }
db.run(
  "insert into users(username,name,role,password_hash,settings,created_at) values(?,'Demo','admin',?,?,?)",
  'demo',
  await hashPassword('demo-voyen-2026'),
  JSON.stringify({ tz: 'America/Mexico_City', lang: 'es' }),
  new Date().toISOString(),
)

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]
const ago = (d: number, h = 21) => {
  const t = new Date(Date.now() - d * 864e5)
  t.setHours(h, Math.floor(rnd() * 59), 0, 0)
  return new Date(Math.min(t.getTime(), Date.now() - 6e4)).toISOString()
}
const failed: string[] = []
const add = (kind: string, q: string, year?: number) => patient.run(true, () => find(kind, q, year))
async function find(kind: string, q: string, year?: number) {
  try {
    const r = await searchAll(q, [kind], c),
      h =
        r.items.find(i => (!year || i.year === year) && norm(i.title) === norm(q)) ??
        r.items.find(i => !year || i.year === year) ??
        r.items[0]
    const id = saveWork(db, 1, await fetchDetails(h.provider, h.externalId, kind, c))
    ensureEntry(db, 1, id)
    return id
  } catch {
    failed.push(q)
    const id = saveWork(db, 1, { kind, title: q, year })
    ensureEntry(db, 1, id)
    return id
  }
}
const log = (id: number, i: LogInput) => logEvent(db, 1, id, i)
const set = (id: number, o: Record<string, string | number>) => {
  for (const [k, v] of Object.entries(o)) db.run(`update entries set ${k}=? where work_id=?`, v, id)
}

// Una serie vista de principio a fin o hasta cierto punto, a ritmo humano.
async function show(
  q: string,
  year: number,
  from: number,
  count: number,
  plat: string,
  o: { with?: string; rating?: number; every?: number } = {},
) {
  const id = await add('tv', q, year),
    us = workDetail(db, 1, id)
      .units.filter(u => u.season > 0 && u.airDate && u.airDate <= new Date().toISOString().slice(0, 10))
      .slice(0, count)
  let d = from
  for (const u of us) {
    log(id, {
      season: u.season,
      number: u.number,
      label: u.title,
      at: ago(Math.max(0, d)),
      platform: plat,
      device: pick(['Tele de la sala', 'Tele de la sala', 'iPad']),
      companions: o.with && rnd() < 0.8 ? o.with : null,
    })
    d -= rnd() < 0.35 ? 0 : (o.every ?? 1) + Math.floor(rnd() * 3)
  }
  if (o.rating) set(id, { rating: o.rating })
  return id
}
await show('Dark', 2017, 330, 99, 'Netflix', { with: 'Mariana', rating: 5 })
await show('Severance', 2022, 150, 99, 'Apple TV', { rating: 4.5 })
await show('The Bear', 2022, 240, 18, 'Disney+', { with: 'Mariana', rating: 4.5, every: 3 })
await show('Andor', 2022, 26, 15, 'Disney+', { every: 1 })
const got = await show('The Witcher', 2019, 200, 5, 'Netflix')
set(got, { status: 'dropped', drop_reason: 'Me aburrió', rating: 2 })

for (const [q, y, d, plat, who, r] of [
  ['Roma', 2018, 300, 'Netflix', 'Mariana', 4.5],
  ['Dune: Part Two', 2024, 270, 'Cine', 'Luis', 5],
  ['Parasite', 2019, 221, 'Prime Video', null, 5],
  ['Interstellar', 2014, 180, 'Prime Video', 'Mariana', 4.5],
  ['Spirited Away', 2001, 140, 'Netflix', 'Mariana', 5],
  ['Oppenheimer', 2023, 96, 'Cine', 'Luis', 4],
  ['Coco', 2017, 55, 'Disney+', 'Familia', 4.5],
  ['Whiplash', 2014, 12, 'Netflix', null, 4.5],
] as const) {
  const id = await add('movie', q, y)
  log(id, { at: ago(d, 20), platform: plat, companions: who, device: plat === 'Cine' ? null : 'Tele de la sala' })
  set(id, { rating: r })
}
for (const [q, y] of [
  ['Blade Runner 2049', 2017],
  ['Perfect Days', 2023],
] as const)
  set(await add('movie', q, y), { created_at: ago(260) })

const fri = await add('anime', 'Frieren Beyond Journey', 2023)
for (let n = 1, d = 75; n <= 19; n++, d -= 1 + Math.floor(rnd() * 5))
  log(fri, { number: n, at: ago(Math.max(1, d), 22), platform: 'Crunchyroll', device: 'iPad' })
// La misma historia en otra temporada y en papel: aparecen juntas en la vista por saga.
await add('anime', "Frieren: Beyond Journey's End Season 2", 2026)
await add('manga', 'Frieren: Beyond Journey’s End', 2020)
const mob = await add('anime', 'Mob Psycho 100', 2016)
for (let n = 1; n <= 12; n++) log(mob, { number: n, at: ago(200 - n), platform: 'Crunchyroll' })
set(mob, { rating: 4.5 })
const vag = await add('manga', 'Vagabond')
log(vag, { numberFrom: 1, number: 120, at: null })
for (let n = 121, d = 90; n < 180 && d > 0; d -= 1 + Math.floor(rnd() * 4)) {
  const k = 1 + Math.floor(rnd() * 5)
  log(vag, { numberFrom: n, number: n + k - 1, at: ago(d, 23), platform: 'Tomo físico' })
  n += k
}
const solo = await add('manga', 'Solo Leveling')
for (let n = 1, d = 40; n < 88 && d >= 0; d--)
  if (rnd() < 0.8) {
    const k = 1 + Math.floor(rnd() * 4)
    log(solo, { numberFrom: n, number: n + k - 1, at: ago(d, 13), platform: 'Webtoon', device: 'Celular' })
    n += k
  }
set(solo, { resume_url: 'https://www.webtoons.com' })
const orv = await add('novel', "Omniscient Reader's Viewpoint")
for (let n = 1, d = 120; d > 3; d -= 2 + Math.floor(rnd() * 4)) {
  log(orv, { numberFrom: n, number: n + 2, at: ago(d, 8), platform: 'Web', device: 'Celular' })
  n += 3
}
const book = async (q: string, y: number, from: number, pace: number, stop = 1, r?: number) => {
  const id = await add('book', q, y),
    tot = workDetail(db, 1, id).total ?? 300
  if (!workDetail(db, 1, id).total) db.run('update works set total=? where id=?', tot, id)
  let p = 0,
    d = from
  while (p < Math.round(tot * stop) && d >= 0) {
    p = Math.min(Math.round(tot * stop), p + pace + Math.floor(rnd() * 20))
    log(id, { number: p, at: ago(d, 7), platform: 'Kindle' })
    d -= 1 + Math.floor(rnd() * 2)
  }
  if (r) set(id, { rating: r })
  return id
}
await book('Pedro Páramo Juan Rulfo', 1955, 310, 25, 1, 5)
await book('Project Hail Mary Andy Weir', 2021, 130, 35, 1, 4.5)
await book('Dune Frank Herbert', 1965, 24, 28, 0.55)
const had = await add('game', 'Hades', 2020)
for (let d = 160; d > 60; d -= 2 + Math.floor(rnd() * 6))
  log(had, { minutes: 40 + Math.floor(rnd() * 100), at: ago(d, 22), platform: 'Switch' })
set(had, { rating: 5, status: 'done' })
const cel = await add('game', 'Celeste', 2018)
for (let d = 20; d > 0; d -= 3) log(cel, { minutes: 30 + Math.floor(rnd() * 60), at: ago(d, 19), platform: 'Switch' })
const rad = await add('podcast', 'Radiolab'),
  last = workDetail(db, 1, rad).units.slice(-9)
last.forEach((u, i) =>
  log(rad, { number: u.number, label: u.title, at: ago(60 - i * 7, 9), platform: 'Pocket Casts', device: 'Celular' }),
)
for (let d = 200; d >= 0; d -= 1 + Math.floor(rnd() * 4)) {
  const [ch, v] = pick([
    ['Veritasium', 'The Surprising Genius of Sewing Machines'],
    ['Kurzgesagt', 'The Egg'],
    ['Jaime Altozano', 'Por qué suena tan bien esta canción'],
    ['Fireship', '100 seconds of SQLite'],
    ['CuriosaMente', '¿Qué es el tiempo?'],
  ])
  capture(db, 1, {
    kind: 'channel',
    title: ch,
    label: v,
    at: ago(d, 15),
    platform: 'YouTube',
    device: 'Computadora',
    minutes: 6 + Math.floor(rnd() * 20),
    source: 'demo',
  })
}
await add('tv', 'Shogun', 2024)
await add('book', 'Cien años de soledad')
await add('anime', 'Vinland Saga', 2019)
for (const n of [44, 45, 46])
  capture(db, 1, {
    kind: 'manga',
    title: 'Solo Leveling Ragnarok Español',
    number: n,
    platform: 'Web',
    source: 'extension',
    at: ago(1),
  })
capture(db, 1, { kind: 'movie', title: 'El viaje de Chihiro', year: 2001, platform: 'Jellyfin', source: 'jellyfin' })
for (const [p, v] of [
  ['Netflix', 249],
  ['Disney+', 299],
  ['Crunchyroll', 119],
  ['Prime Video', 99],
] as const)
  db.run('insert into subscriptions(user_id,platform,price,currency) values(1,?,?,?)', p, v, 'MXN')
db.run(
  'update entries set updated_at=coalesce((select max(at) from events e where e.work_id=entries.work_id),created_at)',
)
// Andor abre el inicio: enseña mejor el avance por episodio.
db.run('update entries set updated_at=? where work_id=?', new Date().toISOString(), andor)
family(db)
musicDemo(db)
console.log(
  `Demo lista: ${db.get('select count(*) n from works')!.n} obras, ${db.get('select count(*) n from events')!.n} registros. Sin fuente: ${failed.join(', ') || 'ninguna'}`,
)
db.close()

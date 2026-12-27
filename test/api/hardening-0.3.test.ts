// Fallos encontrados en la revisión previa a la 0.3.0. Cada prueba es uno que ya ocurrió.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bulk, restoreBulk } from '../../server/library/bulk.ts'
import { capture } from '../../server/library/capture.ts'
import { parseImport, runImport } from '../../server/transfer/importers.ts'
import * as L from '../../server/library/library.ts'
import { SERVICES, addLink, links, removeLink, syncLink, trimLinks } from '../../server/links/index.ts'
import { putSession } from '../../server/links/audiobookshelf.ts'
import { lastfm } from '../../server/links/lastfm.ts'
import { fromListen } from '../../server/links/listenbrainz.ts'
import { addListens, mainArtist, previewListens } from '../../server/library/music.ts'
import { fetchJson } from '../../server/core/net.ts'
import { readFiles } from '../../web/lib/unzip.ts'
import { setup } from '../helpers.ts'

const add = (db: any, kind: string, title: string, total?: number) => {
  const id = L.saveWork(db, 1, { kind, title, total })
  L.ensureEntry(db, 1, id, 'active')
  return id
}
const events = (db: any) => db.all('select number,day from events order by id').map((e: any) => ({ ...e }))
const plays = (db: any) => db.get('select count(*) n from listens').n

test('otra edición, más larga o más corta, no detiene la lectura ni la importación', () => {
  const { db } = setup(),
    a = add(db, 'audiobook', 'Emma', 600),
    b = add(db, 'book', 'Persuasión', 300)
  putSession(db, 1, {
    id: 's',
    libraryItemId: 'x',
    mediaType: 'book',
    mediaMetadata: { title: 'Emma' },
    duration: 612 * 60,
    currentTime: 612 * 60,
    timeListening: 900,
    updatedAt: Date.now() - 36e5,
  })
  assert.equal(L.workDetail(db, 1, a).progress.percent, 100)
  runImport(db, 1, parseImport('csv', 'Título,Autor,Páginas,Fecha\nPersuasión,Austen,320,2024-02-02').rows)
  assert.equal(L.workDetail(db, 1, b).progress.number, 300)
  // Terminar una edición corta es terminar el libro.
  capture(db, 1, { kind: 'audiobook', title: 'Emma', total: 500, number: 500, sure: true, at: '2024-01-01' })
  assert.equal(events(db).at(-1).number, 600)
  // A mano sí se avisa: ahí es un error de dedo.
  assert.throws(() => L.logEvent(db, 1, b, { number: 301 }), /Solo llega a 300/)
})
test('una conexión nueva no hereda el número ni el avance de la que se quitó', async () => {
  const { db } = setup(),
    real = SERVICES.lastfm
  let go = () => {}
  const wait = new Promise<void>(r => (go = r))
  SERVICES.lastfm = {
    ...real,
    check: async c => c.user,
    sync: async ({ config, save }) => {
      if (config.user === 'mal') await wait
      save(config.user)
    },
  }
  try {
    const key = 'a'.repeat(32),
      first = await addLink(db, '.', 1, 'lastfm', { user: 'mal', key }, true)
    removeLink(db, 1, first)
    const second = await addLink(db, '.', 1, 'lastfm', { user: 'bien', key }, true)
    go()
    await new Promise(r => setTimeout(r, 20))
    assert.notEqual(first, second)
    assert.equal(db.get('select cursor from links')!.cursor, 'bien')
    assert.equal(links(db, 1)[0].error, null)
  } finally {
    SERVICES.lastfm = real
  }
})
test('quien deja de administrar pierde los servidores de la red', async () => {
  const { db } = setup(),
    put = (kind: string) =>
      Number(
        db.run("insert into links(user_id,kind,name,config,created_at) values(1,?,?,'{}','2026-01-01')", kind, kind)
          .lastInsertRowid,
      )
  const abs = put('audiobookshelf')
  put('lastfm')
  db.run("update users set role='member' where id=1")
  await syncLink(db, '.', abs)
  assert.match(links(db, 1).find(l => l.id === abs)!.error!, /Solo quien administra/)
  trimLinks(db, 1, 'member')
  assert.deepEqual(
    links(db, 1).map(l => l.kind),
    ['lastfm'],
  )
  trimLinks(db, 1, 'child')
  assert.equal(links(db, 1).length, 0)
})
test('spotify: el archivo corto y el completo no se cuentan dos veces', () => {
  const { db } = setup(),
    put = (x: object) => addListens(db, 1, parseImport('spotify', JSON.stringify([x])).listens!, 'spotify')
  put({ endTime: '2026-03-01 14:05', artistName: 'Björk', trackName: 'Jóga', msPlayed: 300000 })
  put({
    ts: '2026-03-01T14:05:33Z',
    ms_played: 300000,
    master_metadata_track_name: 'Jóga',
    master_metadata_album_artist_name: 'Björk',
  })
  assert.equal(plays(db), 1)
})
test('last.fm: lo que llega tarde se anota y lo borrado no vuelve', async () => {
  const { db } = setup(),
    real = globalThis.fetch,
    t = Math.floor(Date.now() / 1000) - 9e4
  const all = [{ name: 'Uno', uts: t }]
  globalThis.fetch = (async (u: any) => {
    const q = new URL(String(u)).searchParams,
      track = all
        .filter(x => x.uts >= Number(q.get('from') ?? 0) && x.uts <= Number(q.get('to') ?? Infinity))
        .map(x => ({ name: x.name, artist: { '#text': 'A' }, date: { uts: String(x.uts) } }))
    return Response.json({ recenttracks: { track, '@attr': { totalPages: '1' } } })
  }) as any
  try {
    let cursor = ''
    const sync = () =>
      lastfm.sync({
        db,
        user: 1,
        config: { user: 'u', key: 'a'.repeat(32) },
        cursor,
        save: c => {
          cursor = c
        },
      })
    await sync()
    assert.equal(plays(db), 1)
    db.run('delete from listens')
    all.push({ name: 'Tarde', uts: t - 3600 })
    await sync()
    assert.deepEqual(
      db.all('select s.title from listens l join songs s on s.id=l.song_id').map(x => x.title),
      ['Tarde'],
    )
    await sync()
    assert.equal(plays(db), 1)
  } finally {
    globalThis.fetch = real
  }
})
test('una fuente que responde una página en vez de datos da un error claro', async () => {
  const real = globalThis.fetch
  globalThis.fetch = (async () => new Response('<!DOCTYPE html>')) as any
  try {
    await assert.rejects(fetchJson('https://ejemplo.test/x'), (e: any) => e.status === 502)
  } finally {
    globalThis.fetch = real
  }
})
test('hoja: "Visto" con sí y no es un estado', () => {
  const s = (t: string) => parseImport('csv', t).rows.map(r => r.status)
  assert.deepEqual(s('Título,Visto\nCoco,Sí\nDune,No'), ['done', 'planned'])
  assert.deepEqual(s('Título,Autor,Leído,Fecha\nEmma,Austen,Sí,\nIlíada,Homero,No,'), ['done', 'planned'])
  assert.deepEqual(s('Título,Visto\nCoco,2024-01-02'), ['done'])
})
test('hoja: fechas, duraciones y miles como los escribe la gente', () => {
  const one = (head: string, v: string) => parseImport('csv', `Título\t${head}\nX\t${v}`).rows[0]
  for (const [v, day] of [
    ['5 de marzo de 2024', '2024-03-05'],
    ['5 ene 2024', '2024-01-05'],
    ['martes 5 de enero de 2021', '2021-01-05'],
    ['15 abr 2024', '2024-04-15'],
    ['2 dic 2023', '2023-12-02'],
    ['Jan 5, 2024', '2024-01-05'],
    ['12/05/98', '1998-05-12'],
    ['agosto 2024', null],
  ])
    assert.equal(one('Fecha', v!).day, day, v!)
  assert.deepEqual([one('Fecha', 'agosto 2024').status, one('Fecha', 'agosto 2024').event], ['done', true])
  assert.equal(parseImport('csv', 'Título,Fecha\nX,agosto 2024').sheet!.badDates, 1)
  for (const [v, m] of [
    ['2h 35min', 155],
    ['1:45', 105],
    ['1h30m', 90],
    ['2 horas', 120],
    ['169', 169],
    ['95 min', 95],
  ] as const)
    assert.equal(one('Duración', v).minutes, m, v)
  assert.equal(one('Autor\tPáginas', 'Y\t1,138').total, 1138)
  assert.equal(parseImport('csv', 'Const,Title,Your Rating\ntt1,X,5').rows[0].rating, 2.5)
})
test('entradas enormes o rotas no congelan ni tiran el servidor', () => {
  const start = performance.now()
  previewListens(setup().db, 1, [{ at: '2024-01-01T00:00:00Z', title: 't', artist: `a${' '.repeat(2e5)}b` }])
  assert.ok(performance.now() - start < 500)
  assert.equal(mainArtist('Rosalía feat. Travis Scott'), 'Rosalía')
  assert.equal(parseImport('csv', `Title,Rating\n${'X,3\n'.repeat(2e5)}`).rows.length, 2e5)
  assert.equal(fromListen({ listened_at: 1.7e15, track_metadata: { track_name: 'a', artist_name: 'b' } })!.at, '')
})
test('deshacer un lote solo devuelve lo que cambió', () => {
  const { db } = setup(),
    id = add(db, 'movie', 'Coco'),
    many = JSON.stringify(Array.from({ length: 40 }, (_, i) => `t${i}`))
  const before = bulk(db, 1, [id], [{ do: 'favorite', on: true }])
  db.run("update entries set status='done', tags=? where work_id=?", many, id)
  restoreBulk(db, 1, before)
  const e = db.get('select status,favorite,tags from entries where work_id=?', id)!
  assert.deepEqual({ ...e }, { status: 'done', favorite: 0, tags: many })
})
test('varias hojas juntas llevan un solo encabezado', async () => {
  const f = (name: string, t: string) => new File([t], name)
  assert.equal(
    await readFiles([f('a.csv', 'Name,Date\nA,1'), f('b.csv', 'Name,Date\nB,2')], /./),
    'Name,Date\nA,1\nB,2',
  )
})

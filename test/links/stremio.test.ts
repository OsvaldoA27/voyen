import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateSync } from 'node:zlib'
import { setup } from '../helpers.ts'
import { logEvent } from '../../server/library/events.ts'
import { addLink, links, removeLink } from '../../server/links/index.ts'
import { stremio, watchedIn } from '../../server/links/stremio.ts'

const pack = (ids: string[], on: string[]) => {
  const b = new Uint8Array(Math.ceil(ids.length / 8))
  let last = 0
  ids.forEach((x, i) => {
    if (on.includes(x)) b[(last = i) >> 3] |= 1 << (i & 7)
  })
  return `${ids[last]}:${last + 1}:${deflateSync(b).toString('base64')}`
}
test('stremio: los episodios vistos se leen aunque la serie haya ganado otros antes o después', () => {
  const ids = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `tt2934286:1:${a + i}`)
  // El ejemplo de la documentación de Stremio.
  const real = watchedIn('tt2934286:1:5:5:eJyTZwAAAEAAIA==', ids(1, 9))
  assert.ok(real.includes('tt2934286:1:5'))
  const f = pack(ids(1, 12), ['tt2934286:1:2', 'tt2934286:1:10'])
  for (const list of [ids(1, 12), ids(1, 40), ['tt2934286:0:1', ...ids(1, 12)]])
    assert.deepEqual(watchedIn(f, list), ['tt2934286:1:2', 'tt2934286:1:10'])
  assert.deepEqual(watchedIn(f, ids(3, 12)), ['tt2934286:1:10'])
  assert.deepEqual(watchedIn(f, ['otro']), [])
  assert.deepEqual(watchedIn('tt1:1:1:1:no-es-esto', ['tt1:1:1']), [])
})

test('stremio: lo de antes sin fecha, lo nuevo con la suya, y la contraseña no se guarda', async () => {
  const day = 864e5,
    iso = (ms: number) => new Date(ms).toISOString()
  let clock = Date.parse('2026-12-20T12:00:00Z')
  mock.timers.enable({ apis: ['Date'], now: clock })
  const pass = (min: number) => mock.timers.setTime((clock += min * 6e4))
  const videos = [
      { id: 'tt1:0:1', season: 0, episode: 1 },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `tt1:1:${i + 1}`, season: 1, episode: i + 1 })),
    ].reverse(),
    ids = ['tt1:0:1', ...Array.from({ length: 8 }, (_, i) => `tt1:1:${i + 1}`)],
    items: any[] = [],
    asked: string[] = []
  const put = (x: any) => {
    const i = items.findIndex(y => y._id === x._id)
    i < 0 ? items.push({ ...x, at: clock }) : (items[i] = { ...x, at: clock })
  }
  mock.method(globalThis, 'fetch', async (url: string, init: any) => {
    const path = url.split('/').pop()!,
      b = init?.body ? JSON.parse(init.body) : {}
    asked.push(path)
    if (path === 'login')
      return Response.json(
        b.password === 'buena' ? { result: { authKey: 'S' } } : { error: { code: 3, message: 'Wrong passphrase' } },
      )
    if (path === 'logout') return Response.json({ result: { success: b.authKey === 'S' } })
    if (path === 'tt1.json') return Response.json({ meta: { videos } })
    if (path === 'tt404.json') return new Response('', { status: 404 })
    if (b.authKey !== 'S') return Response.json({ error: { code: 1, message: 'Session does not exist' } })
    if (path === 'datastoreMeta') return Response.json({ result: items.map(x => [x._id, x.at]) })
    return Response.json({ result: items.filter(x => b.ids.includes(x._id)) })
  })
  process.env.NO_JOBS = '1'
  try {
    const { db, add } = setup(),
      events = (title: string) =>
        db
          .all(
            'select v.season s, v.number_from f, v.number n, v.at from events v join works w on w.id=v.work_id where w.title=? order by v.id',
            title,
          )
          .map(e => [e.s, e.f, e.n, e.at]),
      status = (title: string) =>
        db.get('select e.status s from entries e join works w on w.id=e.work_id where w.title=?', title)?.s
    await assert.rejects(addLink(db, '', 1, 'stremio', { email: 'a@b.mx', password: 'mala' }, false), /no aceptó/)

    const dark = (on: string[], last: number, video: string) =>
        put({
          _id: 'tt1',
          name: 'Dark',
          type: 'series',
          state: { watched: pack(ids, on), lastWatched: iso(last), video_id: video },
        }),
      film = (id: string, name: string, times: number, last: number) =>
        put({ _id: id, name, type: 'movie', state: { timesWatched: times, lastWatched: iso(last) } })
    logEvent(db, 1, add({ kind: 'movie', title: 'Ran', year: 1985 }), { at: '2020-01-01T10:00:00Z' })
    const old = clock - 100 * day
    dark(['tt1:0:1', 'tt1:1:1', 'tt1:1:2', 'tt1:1:4'], old, 'tt1:1:4')
    film('tt2', 'Coco', 1, old)
    film('tt3', 'Sin ver', 0, old)
    film('tt4', 'Ran', 1, old)
    put({ _id: 'tt404', name: 'Borrada', type: 'series', state: { watched: pack(['tt404:1:1'], ['tt404:1:1']) } })
    put({ _id: 'yt_id:x', name: 'Un canal', type: 'channel', state: { timesWatched: 3 } })

    const id = await addLink(db, '', 1, 'stremio', { email: 'a@b.mx', password: 'buena' }, false),
      row = () => db.get('select * from links where id=?', id)!
    assert.ok(!row().config.includes('buena'))
    const sync = async () => {
      const l = row()
      await stremio.sync({
        db,
        user: 1,
        config: JSON.parse(l.config),
        cursor: l.cursor,
        save: c => void db.run('update links set cursor=? where id=?', c, id),
      })
    }
    while (links(db, 1)[0].running) await new Promise(r => setImmediate(r))
    assert.equal(links(db, 1)[0].error, null)
    assert.deepEqual(events('Dark'), [
      [0, null, 1, null],
      [1, 1, 2, null],
      [1, null, 4, iso(old)],
    ])
    assert.deepEqual([status('Dark'), status('Coco'), status('Sin ver')], ['paused', 'done', undefined])
    assert.deepEqual(events('Coco'), [[null, null, null, iso(old)]])
    assert.equal(events('Ran').length, 1, 'ya estaba anotada')

    // Nada cambió: no se piden fichas.
    pass(15)
    asked.length = 0
    await sync()
    assert.deepEqual(asked, ['datastoreMeta'])

    // Uno nuevo, con su fecha.
    pass(15)
    dark(['tt1:0:1', 'tt1:1:1', 'tt1:1:2', 'tt1:1:4', 'tt1:1:5'], clock - 6e4, 'tt1:1:6')
    film('tt2', 'Coco', 2, clock - 6e4)
    await sync()
    assert.deepEqual(events('Dark').at(-1), [1, null, 5, iso(clock - 6e4)])
    assert.equal(status('Dark'), 'active')
    assert.equal(events('Coco').length, 2)

    // Marcar el resto de golpe no es haberlo visto en 15 minutos. Lo borrado del diario no vuelve.
    db.run('delete from events where number=5')
    pass(15)
    dark(ids, clock - 6e4, 'tt1:1:8')
    await sync()
    assert.deepEqual(events('Dark').slice(-3), [
      [1, null, 3, null],
      [1, 6, 7, null],
      [1, null, 8, iso(clock - 6e4)],
    ])

    asked.length = 0
    removeLink(db, 1, id)
    while (!asked.length) await new Promise(r => setTimeout(r, 5))
    assert.deepEqual(asked, ['logout'])
  } finally {
    mock.restoreAll()
    mock.timers.reset()
  }
})

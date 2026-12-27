import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from '../helpers.ts'
import { logEvent } from '../../server/library/events.ts'
import { profileOf, steam } from '../../server/links/steam.ts'

test('steam: acepta número, nombre o dirección del perfil', () => {
  assert.deepEqual(profileOf('76561190000000001'), { id: '76561190000000001' })
  assert.deepEqual(profileOf('https://steamcommunity.com/profiles/76561190000000001/'), { id: '76561190000000001' })
  assert.deepEqual(profileOf('https://steamcommunity.com/id/ana/games?tab=all'), { name: 'ana' })
  assert.deepEqual(profileOf('ana'), { name: 'ana' })
})

test('steam: lo de antes entra sin fecha, lo nuevo como sesión, y nada se cuenta dos veces', async () => {
  const day = 864e5,
    at = (ms: number) => Math.floor(ms / 1000),
    game = (appid: number, name: string, playtime_forever: number, last: number) => ({
      appid,
      name,
      playtime_forever,
      rtime_last_played: last && at(last),
    })
  let clock = Date.parse('2026-12-20T12:00:00Z'),
    response: any = {}
  mock.timers.enable({ apis: ['Date'], now: clock })
  const pass = (min: number) => mock.timers.setTime((clock += min * 6e4))
  mock.method(globalThis, 'fetch', async () => Response.json({ response }))
  try {
    const { db, add } = setup(),
      config = { user: '76561190000000001', key: 'a'.repeat(32) }
    let cursor = ''
    const sync = () => steam.sync({ db, user: 1, config, cursor, save: c => (cursor = c) }),
      events = (title: string) =>
        db
          .all(
            'select v.minutes m, v.at from events v join works w on w.id=v.work_id where w.title=? order by v.id',
            title,
          )
          .map(e => ({ ...e })),
      status = (title: string) =>
        db.get('select e.status s from entries e join works w on w.id=e.work_id where w.title=?', title)?.s

    await assert.rejects(sync(), /no deja ver tus juegos/)
    assert.equal(cursor, '')

    // Una hora ya anotada a mano, y terminado.
    const mine = add({ kind: 'game', title: 'Celeste' })
    logEvent(db, 1, mine, { minutes: 60, at: '2026-01-01T10:00:00Z' })
    db.run("update entries set status='done' where work_id=?", mine)
    const old = game(1, 'Portal™ 2', 600, clock - 900 * day),
      live = game(2, 'Hades', 90, clock - 2 * day),
      done = game(3, 'Celeste', 100, clock - 200 * day),
      games = [old, live, done, game(4, 'Sin tocar', 0, 0)]
    response = { game_count: 4, games }
    await sync()
    assert.deepEqual(events('Portal 2'), [{ m: 600, at: null }])
    assert.deepEqual([status('Portal 2'), status('Hades'), status('Celeste')], ['paused', 'active', 'done'])
    assert.deepEqual(
      events('Celeste').map(e => e.m),
      [60, 40],
    )
    assert.equal(status('Sin tocar'), undefined)

    // Mientras juega el total sube; se anota una vez, cuando se queda quieto.
    pass(15)
    live.playtime_forever = 110
    await sync()
    pass(30)
    live.playtime_forever = 140
    live.rtime_last_played = at(clock)
    const end = new Date(at(clock) * 1000).toISOString()
    await sync()
    pass(30)
    await sync()
    assert.equal(events('Hades').length, 1)
    pass(15)
    await sync()
    pass(15)
    await sync()
    assert.deepEqual(events('Hades'), [
      { m: 90, at: null },
      { m: 50, at: end },
    ])

    // Lo borrado no vuelve. Un juego que estaba oculto con muchas horas no es una sesión de hoy.
    db.run('delete from events where minutes=50')
    games.push(game(5, 'Escondido', 5000, clock - 300 * day))
    pass(15)
    await sync()
    assert.equal(events('Hades').length, 1)
    assert.deepEqual(events('Escondido'), [{ m: 5000, at: null }])
  } finally {
    mock.restoreAll()
    mock.timers.reset()
  }
})

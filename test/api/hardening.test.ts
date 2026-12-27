// Fallos encontrados en la revisión previa a la 0.2.0. Cada prueba es uno que ya ocurrió.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { family } from '../helpers.ts'
import { isPrivate } from '../../server/core/net.ts'

const share = async (call: any, kind: string, ref: number) => {
  const { path } = (await call('POST', '/api/shares', { kind, ref })).json
  return `/api/public/${path.slice(-24)}`
}
test('lo vimos juntos: quien no lo anotó solo puede quitar lo suyo', async () => {
  const { ana, asLuis, luis, work, c } = await family(),
    id = await work(ana, { kind: 'movie', title: 'Coco' }),
    count = () => c.db.get('select count(*) n from events')!.n,
    his = () => c.db.get('select id from events where user_id=?', luis)!.id
  await ana('POST', `/api/works/${id}/together`, { with: [luis], at: new Date().toISOString() })
  await asLuis('DELETE', `/api/events/${his()}?together=1`)
  assert.equal(count(), 1)
  const other = await work(ana, { kind: 'movie', title: 'Ran' }),
    mine = (await ana('POST', `/api/works/${other}/together`, { with: [luis], at: new Date().toISOString() })).json
  assert.equal(count(), 3)
  c.db.run("update events set created_at='2020-01-01T00:00:00.000Z' where id=?", mine.id)
  await ana('DELETE', `/api/events/${mine.id}?together=1`)
  assert.equal(count(), 2, 'pasado un rato, tampoco quien lo anotó')
})
test('un enlace viejo nunca enseña otra obra ni otra lista', async () => {
  const { ana, work, c } = await family(),
    id = await work(ana, { kind: 'movie', title: 'Pública' }),
    url = await share(ana, 'work', id)
  await ana('DELETE', `/api/works/${id}`)
  assert.equal(await work(ana, { kind: 'book', title: 'Secreta' }), id, 'el número se reutiliza')
  assert.equal((await ana('GET', url)).status, 404)
  const l = (await ana('POST', '/api/lists', { name: 'Pública' })).json.id,
    list = await share(ana, 'list', l)
  await ana('DELETE', `/api/lists/${l}`)
  assert.equal((await ana('POST', '/api/lists', { name: 'Secreta' })).json.id, l)
  assert.equal((await ana('GET', list)).status, 404)
  // Al unir dos fichas, el enlace sigue a la que queda.
  const a = await work(ana, { kind: 'movie', title: 'Ran' }),
    b = await work(ana, { kind: 'movie', title: 'Ran (1985)' }),
    kept = await share(ana, 'work', a)
  await ana('POST', `/api/works/${a}/merge`, { into: b })
  assert.equal((await ana('GET', kept)).json.items[0].title, 'Ran (1985)')
  assert.equal(c.db.get('select count(*) n from shares')!.n, 1)
})
test('un enlace público no lleva direcciones con claves', async () => {
  const { ana, work, c } = await family(),
    id = await work(ana, { kind: 'podcast', title: 'Privado' }),
    url = await share(ana, 'work', id),
    item = async () => (await ana('GET', url)).json.items[0]
  c.db.run("insert into external_ids values(?,'rss','https://x.org/feed?auth=SECRETO')", id)
  c.db.run("insert into external_ids values(?,'imdb','tt1')", id)
  assert.deepEqual((await item()).ids, [{ provider: 'imdb', externalId: 'tt1' }])
  for (const [cover, out] of [
    ['http://192.168.1.5:32400/a?X-Plex-Token=T', null],
    ['https://plex.example.com/a?X-Plex-Token=T', null],
    ['https://u:p@example.com/a.jpg', null],
    ['https://10.0.0.1/a.jpg', null],
    ['https://image.tmdb.org/t/p/w500/a.jpg', 'https://image.tmdb.org/t/p/w500/a.jpg'],
  ]) {
    c.db.run('update works set cover_url=? where id=?', cover, id)
    assert.equal((await item()).coverUrl, out)
  }
})
test('borrar perfiles: cada vez deja su copia, y quien llega después no hereda nada', async () => {
  const { ana, luis, mia, c } = await family()
  await ana('PUT', '/api/media-users', { source: 'jellyfin', name: 'mia-tv', profile: mia })
  await ana('DELETE', `/api/profiles/${mia}`)
  assert.equal((await ana('POST', '/api/profiles', { name: 'Eva', role: 'child' })).json.id, mia)
  assert.equal((await ana('GET', '/api/media-users')).json[0].profile, null)
  await new Promise(r => setTimeout(r, 5))
  await ana('DELETE', `/api/profiles/${luis}`)
  assert.equal(readdirSync(join(c.dataDir, 'backups', 'antes-de-borrar-perfil')).length, 2)
})
test('al volverse infantil se apaga su calendario', async () => {
  const { ana, asLuis, luis, c } = await family()
  await asLuis('POST', '/api/me/calendar', { on: true })
  const key = () => JSON.parse(c.db.get('select settings from users where id=?', luis)!.settings).calendarKey
  assert.ok(key())
  await ana('PATCH', `/api/profiles/${luis}`, { role: 'child' })
  assert.equal(key(), undefined)
})
test('una lista grande se recibe, y direcciones raras siguen siendo privadas', async () => {
  const { ana } = await family(),
    items = Array.from({ length: 700 }, (_, i) => ({ kind: 'movie', title: `Obra ${i}`, summary: 'x'.repeat(1500) }))
  const r = await ana('POST', '/api/receive', { items, action: 'planned' })
  assert.equal(r.status, 201)
  for (const ip of ['fec0::1', '64:ff9b:1::1', '2002:7f00:1::', '::7f00:1']) assert.equal(isPrivate(ip), true, ip)
  for (const ip of ['2606:4700::1111', '2a00:1450:4001::1', '8.8.8.8']) assert.equal(isPrivate(ip), false, ip)
})
test('mantener la sesión: sin la casilla, la cookie muere con el navegador y el servidor la vence en un día', async () => {
  const { c } = await family(),
    enter = async (keep?: boolean) => {
      const r = await c.call('POST', '/api/login', { username: 'ana', password: 'una-clave-larga', keep }),
        until = c.db.get('select expires_at e from sessions order by rowid desc limit 1')!.e
      return [/max-age/i.test(r.headers.get('set-cookie')!), Math.round((Date.parse(until) - Date.now()) / 864e5)]
    }
  assert.deepEqual(await enter(false), [false, 1])
  assert.deepEqual(await enter(true), [true, 90])
  assert.deepEqual(await enter(), [true, 90])
})
// Al final: deja bloqueada la dirección que usan las demás pruebas de este archivo.
test('entrar bien no borra los intentos fallidos contra otra cuenta', async () => {
  const { asLuis } = await family(),
    seen: number[] = []
  for (let i = 0; i < 12; i++) {
    seen.push((await asLuis('POST', '/api/login', { username: 'ana', password: `mala-${i}` })).status)
    if (i % 4 === 3) await asLuis('POST', '/api/login', { username: 'luis', password: 'otra-clave-larga' })
  }
  assert.ok(seen.includes(429))
})

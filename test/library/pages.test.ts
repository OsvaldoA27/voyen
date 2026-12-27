import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client, eps, setup } from '../helpers.ts'
import * as L from '../../server/library/index.ts'
import { savePages } from '../../server/library/pages.ts'
import { exportAll, restoreAll } from '../../server/transfer/portability.ts'

const HBO = 'https://www.hbomax.com'
test('la lista del sitio dice a dónde lleva cada episodio, con la numeración de tu ficha', () => {
  const { db, add } = setup(),
    id = add({ kind: 'tv', title: 'Black Clover', units: [...eps(1, 170), ...eps(2, 13)] }, 'active'),
    cr = 'https://www.crunchyroll.com'
  // Crunchyroll sigue contando: el 171 es el primero de la segunda.
  const list = {
    kind: 'anime',
    title: 'Black Clover',
    season: 2,
    platform: 'crunchyroll.com',
    url: `${cr}/es/series/G1/black-clover?ref=x`,
    episodes: [171, 172].map(number => ({ number, url: `${cr}/es/watch/e${number}?t=1` })),
  }
  assert.equal(savePages(db, 1, list), 2)
  assert.equal(savePages(db, 1, list), 2)
  L.logEvent(db, 1, id, { season: 2, number: 1, platform: 'Crunchyroll' })
  const w = L.workDetail(db, 1, id),
    at = (s: number, n: number) => w.units.find(u => u.season === s && u.number === n)!.pages
  assert.deepEqual(at(2, 2), [{ name: 'Crunchyroll', url: `${cr}/es/watch/e172` }])
  assert.deepEqual(at(1, 2), [])
  assert.deepEqual(w.openIn[0], { name: 'Crunchyroll', url: `${cr}/es/series/G1/black-clover`, search: false })
  // El botón de seguir va directo al que falta, y ya no al que acabas de ver.
  assert.deepEqual(w.open, { name: 'Crunchyroll', url: `${cr}/es/watch/e172` })
  // En otro servicio no se inventa: vuelve a la página de la obra.
  L.logEvent(db, 1, id, { season: 1, number: 170, platform: 'Netflix' })
  assert.match(L.workDetail(db, 1, id).open!.url, /netflix/)

  restoreAll(db, 1, JSON.parse(JSON.stringify(exportAll(db, 1))))
  assert.equal(db.get('select count(*) n from pages')!.n, 3)
})
test('mirar una serie ajena no agrega nada, y otro sitio no cuela sus enlaces', async () => {
  const c = await client()
  await c.setup()
  const send = (b: object) =>
      c.call('POST', '/api/captures/pages', { kind: 'tv', title: 'Los faros', url: `${HBO}/show/1`, ...b }),
    episodes = [{ season: 1, number: 1, url: `${HBO}/video/1` }]
  assert.deepEqual((await send({ episodes })).json, { saved: 0 })
  assert.equal((await c.call('GET', '/api/captures')).json.length, 0)
  await c.call('POST', '/api/works', { manual: { kind: 'tv', title: 'Los faros' } })
  assert.deepEqual((await send({ episodes: [...episodes, { number: 2, url: 'https://otro.example/2' }] })).json, {
    saved: 1,
  })
  assert.equal((await send({ episodes: [{ number: 1, url: 'javascript:alert(1)' }] })).status, 422)
  assert.equal((await send({ episodes: [] })).status, 422)
})

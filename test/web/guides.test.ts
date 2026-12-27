import { test } from 'node:test'
import assert from 'node:assert/strict'
import { family } from '../helpers.ts'

test('primeros pasos: se marcan con lo que pasó, son de cada perfil y se acaban al mes', async () => {
  const { ana, asLuis, work, c } = await family(),
    start = async (who: any) => (await who('GET', '/api/home')).json.start
  const none = { added: false, logged: false, imported: false, connected: false }
  assert.deepEqual(await start(ana), none)
  const id = await work(ana, { kind: 'movie', title: 'Coco' })
  await ana('POST', `/api/works/${id}/events`, { at: new Date().toISOString() })
  await ana('POST', '/api/tokens', { name: 'Extensión' })
  assert.deepEqual(await start(ana), { added: true, logged: true, imported: false, connected: true })
  assert.deepEqual(await start(asLuis), none)
  c.db.run("update users set created_at='2020-01-01T00:00:00.000Z'")
  assert.equal(await start(ana), null)
})
test('guías vistas: se guardan por perfil y no tocan los demás ajustes', async () => {
  const { ana, asLuis } = await family(),
    mine = async (who: any) => (await who('GET', '/api/me')).json.settings
  await ana('PATCH', '/api/me/settings', { theme: 'dark' })
  await ana('PATCH', '/api/me/settings', { guides: ['inicio'] })
  assert.deepEqual((await mine(ana)).guides, ['inicio'])
  assert.equal((await mine(ana)).theme, 'dark')
  assert.equal((await mine(asLuis)).guides, undefined)
  assert.equal((await ana('PATCH', '/api/me/settings', { guides: ['x'.repeat(41)] })).status, 422)
})

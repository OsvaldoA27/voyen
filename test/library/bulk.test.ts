import { test } from 'node:test'
import assert from 'node:assert/strict'
import { family } from '../helpers.ts'

test('acciones en lote: estado, etiquetas, lista, deshacer y nada a medias', async () => {
  const { ana, asLuis } = await family(),
    add = async (call: typeof ana, title: string, status = 'planned') =>
      (await call('POST', '/api/works', { status, manual: { kind: 'manga', title } })).json.id as number
  const a = await add(ana, 'Vagabond'),
    b = await add(ana, 'Monster', 'active'),
    other = await add(asLuis, 'Pluto'),
    run = (ids: number[], action: object) => ana('POST', '/api/bulk', { ids, actions: [action] }),
    all = async (q = '') => (await ana('GET', `/api/library?sort=title${q}`)).json.items.map((c: any) => c.status)
  const { before } = (await run([a, b], { do: 'status', status: 'done' })).json
  assert.deepEqual(await all(), ['done', 'done'])
  await run([a, b], { do: 'tag', tag: 'Seinen' })
  assert.equal((await all('&tag=Seinen')).length, 2)
  assert.equal((await ana('POST', '/api/bulk/undo', before)).status, 200)
  assert.deepEqual(
    [await all(), await all('&tag=Seinen')],
    [
      ['active', 'planned'],
      ['active', 'planned'],
    ],
    'la etiqueta puesta después se queda',
  )
  assert.equal((await run([a, other], { do: 'status', status: 'dropped' })).status, 404)
  assert.deepEqual(await all(), ['active', 'planned'], 'si una falla no cambia ninguna')
  const list = (await ana('POST', '/api/lists', { name: 'Clásicos' })).json.id
  assert.equal((await run([a, b], { do: 'list', list })).status, 200)
  assert.equal((await ana('POST', '/api/bulk/undo', [{ ...before[0], id: other }])).status, 200)
  assert.equal((await asLuis('GET', '/api/library')).json.items[0].status, 'planned', 'deshacer no alcanza lo ajeno')
  assert.deepEqual((await ana('GET', '/api/library/ids?q=monster')).json, [b])
  await run([a, b], { do: 'remove' })
  assert.deepEqual([await all(), (await asLuis('GET', '/api/library')).json.total], [[], 1])
  for (const x of [{ do: 'status', status: 'x' }, { do: 'nada' }, { do: 'tag', tag: '' }])
    assert.equal((await run([a], x)).status, 422)
})

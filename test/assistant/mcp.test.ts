import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client, eps } from '../helpers.ts'
import { ensureEntry, entryRow, saveWork } from '../../server/library/library.ts'

async function start(scope = 'ai-write') {
  const c = await client()
  await c.setup()
  const { token } = (await c.call('POST', '/api/tokens', { name: 'Claude', scope })).json,
    auth = { authorization: `Bearer ${token}` }
  let n = 0
  const rpc = (method: string, params?: object, headers: Record<string, string> = {}) =>
    c.call('POST', '/api/mcp', { jsonrpc: '2.0', id: ++n, method, params }, { ...auth, ...headers })
  const use = async (name: string, args: object = {}) => {
    const { result } = (await rpc('tools/call', { name, arguments: args })).json,
      text = result.content[0].text
    return { error: result.isError ? (text as string) : null, data: result.isError ? null : JSON.parse(text) }
  }
  const add = (d: any, status: any = 'planned') => {
    const id = saveWork(c.db, 1, d)
    ensureEntry(c.db, 1, id, status)
    return id
  }
  return { ...c, auth, rpc, use, add }
}

test('mcp: clientes anteriores y actuales', async () => {
  const c = await start()
  const old = (await c.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {} })).json
  assert.equal(old.result.protocolVersion, '2025-06-18')
  assert.equal(
    (await c.call('POST', '/api/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, c.auth)).status,
    202,
  )
  assert.equal((await c.rpc('tools/list')).json.result.resultType, undefined)

  const h = { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'server/discover' }
  const d = (await c.rpc('server/discover', {}, h)).json.result
  assert.equal(d.resultType, 'complete')
  assert.ok(d.supportedVersions.includes('2026-07-28'))
  assert.equal((await c.rpc('tools/list', {}, h)).json.error.code, -32020)
  assert.equal((await c.rpc('no/existe', {}, { ...h, 'mcp-method': 'no/existe' })).status, 404)
  assert.equal((await c.rpc('tools/list', {}, { 'mcp-protocol-version': '1999-01-01' })).json.error.code, -32022)
  assert.equal((await c.call('POST', '/api/mcp', '{', c.auth)).json.error.code, -32700)
  assert.equal((await c.call('GET', '/api/mcp', undefined, c.auth)).status, 405)
  for (const t of (await c.rpc('tools/list')).json.result.tools) {
    assert.equal(t.inputSchema.type, 'object', t.name)
    assert.ok(t.description.length > 20, t.name)
  }
})
test('mcp: cada acceso solo abre lo suyo', async () => {
  const c = await start('ai-read'),
    id = c.add({ kind: 'movie', title: 'Coco' }),
    names = (await c.rpc('tools/list')).json.result.tools.map((t: any) => t.name)
  assert.ok(names.includes('overview') && !names.includes('log_progress'))
  assert.match((await c.use('log_progress', { id })).error!, /read only/)
  assert.equal(c.db.get('select count(*) n from events')!.n, 0)
  // El acceso de la IA no abre la API, y el de la app no abre el MCP.
  assert.equal((await c.call('GET', '/api/home', undefined, c.auth)).status, 401)
  assert.equal((await c.call('DELETE', `/api/works/${id}`, undefined, c.auth)).status, 401)
  const app = (await c.call('POST', '/api/tokens', { name: 'ext' })).json.token
  const r = await c.rpc('tools/list', {}, { authorization: `Bearer ${app}` })
  assert.equal(r.status, 401)
  assert.equal(r.headers.get('www-authenticate'), 'Bearer')
  assert.equal((await c.rpc('tools/list', {}, { origin: 'https://malo.test', host: 'voyen.test' })).status, 403)
})
test('mcp: anotar comprueba lo que un modelo suele inventar', async () => {
  const c = await start(),
    id = c.add({ kind: 'tv', title: 'Dark', ended: true, units: [...eps(1, 10), ...eps(2, 8)] })
  assert.match((await c.use('log_progress', { id, number: 3 })).error!, /Which season/)
  assert.match((await c.use('log_progress', { id, season: 1, number: 40 })).error!, /10 episodes/)
  assert.match((await c.use('log_progress', { id, season: 5, number: 1 })).error!, /no season 5/)
  assert.match((await c.use('log_progress', { id, date: '2999-01-01' })).error!, /future/)
  assert.match((await c.use('log_progress', { id, rating: 9 })).error!, /rating/)
  assert.match((await c.use('log_progress', { id: 999 })).error!, /biblioteca/)
  assert.equal(c.db.get('select count(*) n from events')!.n, 0)

  const first = (await c.use('log_progress', { id, date: '2025-03-02' })).data
  assert.deepEqual(first.logged, { season: 1, number: 1, day: '2025-03-02' })
  const range = (await c.use('log_progress', { id, season: 1, from: 2, number: 10, date: 'unknown' })).data
  assert.equal(range.work.seen, 10)
  assert.match((await c.use('log_progress', { id, season: 1, number: 4 })).error!, /already logged/)
  assert.equal((await c.use('log_progress', { id, season: 1, number: 4, again: true })).error, null)
  assert.equal((await c.use('overview')).data.inProgress[0].next.season, 2)
  assert.equal((await c.use('history', { until: '2025-03-02' })).data.items.length, 1)
  assert.equal((await c.use('history', { until: '2025-03-01' })).data.items.length, 0)
})
test('mcp: lo que hizo la IA se deshace sin pisar a la persona', async () => {
  const c = await start(),
    id = c.add({ kind: 'movie', title: 'Coco' }),
    row = () => entryRow(c.db, 1, id)
  const log = (await c.use('log_progress', { id })).data
  assert.equal(row().status, 'done')
  await c.use('undo_change', { changeId: log.changeId })
  assert.equal(row().status, 'planned')
  assert.equal(c.db.get('select count(*) n from events')!.n, 0)
  assert.match((await c.use('undo_change', { changeId: log.changeId })).error!, /ya se deshizo/)

  await c.call('PATCH', `/api/works/${id}`, { notes: 'Mía', tags: ['familia'] })
  const edit = (await c.use('update_work', { id, rating: 4, addNote: 'De la IA', addTags: ['música'] })).data
  assert.equal(row().notes, 'Mía\nDe la IA')
  assert.deepEqual(JSON.parse(row().tags), ['familia', 'música'])
  await c.call('PATCH', `/api/works/${id}`, { rating: 5 })
  const u = (await c.call('POST', `/api/ai-changes/${edit.changeId}/undo`, {})).json
  assert.deepEqual(u.kept, ['rating'])
  assert.deepEqual([row().rating, row().notes, row().tags], [5, 'Mía', '["familia"]'])

  const added = (await c.use('add_work', { kind: 'book', title: 'Pedro Páramo', year: 1955 })).data
  assert.match((await c.use('add_work', { kind: 'book', title: 'pedro páramo' })).error!, /already in the library/)
  await c.use('log_progress', { id: added.work.id, number: 20 })
  assert.match((await c.use('undo_change', { changeId: added.changeId })).error!, /registros/)
  const list = (await c.call('GET', '/api/ai-changes')).json
  assert.equal(list[0].who, 'Claude')
  assert.equal(list.length, 4)
  assert.equal((await c.call('GET', '/api/ai-changes', undefined, c.auth)).status, 401)
})
test('mcp: todas las consultas responden', async () => {
  const c = await start(),
    id = c.add({ kind: 'anime', title: 'Frieren', units: eps(1, 28) }, 'active')
  await c.use('log_progress', { id, platform: 'Crunchyroll' })
  for (const [n, a] of [
    ['overview', {}],
    ['search_library', { query: 'frier' }],
    ['get_work', { id }],
    ['history', {}],
    ['stats', { year: 2025 }],
    ['stats', {}],
    ['music', {}],
    ['music', { period: 'all', artist: 'Queen' }],
    ['groups', { by: 'platform' }],
    ['groups', { by: 'saga' }],
    ['undo_change', {}],
  ] as const)
    assert.equal((await c.use(n, a)).error, null, n)
  const w = (await c.use('get_work', { id })).data
  assert.deepEqual([w.seasons[0].episodes, w.seasons[0].seen, w.seasons[0].missing[0]], [28, 1, 2])
  assert.equal((await c.rpc('tools/call', { name: 'toString' })).json.error.code, -32602)
})

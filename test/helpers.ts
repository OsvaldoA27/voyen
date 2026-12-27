import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from '../server/core/db.ts'
import { createApp } from '../server/app.ts'
import { ensureEntry, saveWork, type Details, entryRow } from '../server/library/works.ts'
import { progressOf } from '../server/library/progress.ts'

export function setup(tz = 'America/Mexico_City') {
  const db = openDb(':memory:')
  db.run(
    "insert into users(username,name,role,password_hash,settings,created_at) values(?,'Ana','admin',?,?,?)",
    'ana',
    'x',
    JSON.stringify({ tz }),
    new Date().toISOString(),
  )
  const add = (d: Partial<Details> & { kind: string; title: string }, status: any = 'planned') => {
    const id = saveWork(db, 1, d as Details)
    ensureEntry(db, 1, id, status)
    return id
  }
  const prog = (id: number, today?: string) => progressOf(db, entryRow(db, 1, id), today)
  const status = (id: number) => entryRow(db, 1, id).status
  return { db, add, prog, status }
}
export const eps = (s: number, n: number, from = '2020-01-01') =>
  Array.from({ length: n }, (_, i) => ({
    season: s,
    number: i + 1,
    title: `T${s} Ep ${i + 1}`,
    runtime: 50,
    airDate: new Date(Date.parse(from) + i * 7 * 864e5).toISOString().slice(0, 10),
  }))

export async function client(ip = () => '1.1.1.1') {
  const db = openDb(':memory:'),
    dataDir = mkdtempSync(join(tmpdir(), 'voyen-')),
    app = createApp(db, { dataDir, ip })
  let cookie = ''
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await app.request(path, {
      method,
      headers: {
        ...(cookie && !headers.authorization ? { cookie } : {}),
        'content-type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    const set = r.headers.get('set-cookie')
    if (set && !headers.keep) cookie = set.split(';')[0]
    const text = await r.text()
    let json: any
    try {
      json = JSON.parse(text)
    } catch {
      json = text
    }
    return { status: r.status, json, headers: r.headers }
  }
  return {
    db,
    app,
    call,
    dataDir,
    signOut: () => {
      cookie = ''
    },
    setup: () =>
      call('POST', '/api/setup', { username: 'ana', password: 'una-clave-larga', tz: 'America/Mexico_City' }),
  }
}

/** Otra persona o equipo contra el mismo servidor, con su propia cookie. */
function device(c: Awaited<ReturnType<typeof client>>) {
  let cookie = ''
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await c.app.request(path, {
      method,
      headers: { cookie, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return { status: r.status, json: (await r.json().catch(() => null)) as any }
  }
}
export async function family() {
  const c = await client()
  await c.setup()
  await c.call('PATCH', '/api/me/profile', { name: 'Ana' })
  const make = async (b: object) => (await c.call('POST', '/api/profiles', b)).json.id as number,
    luis = await make({ name: 'Luis', role: 'member', password: 'otra-clave-larga', username: 'luis' }),
    mia = await make({ name: 'Mía', role: 'child' }),
    asLuis = device(c)
  assert.equal((await asLuis('POST', '/api/login', { username: 'luis', password: 'otra-clave-larga' })).status, 200)
  const work = async (who: typeof c.call, b: object, status = 'planned') =>
    (await who('POST', '/api/works', { status, manual: b })).json.id as number
  return { c, ana: c.call, asLuis: asLuis as unknown as typeof c.call, luis, mia, work, device: () => device(c) }
}

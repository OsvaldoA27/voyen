import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setup } from '../helpers.ts'
import * as L from '../../server/library/library.ts'
import { audiobookshelf } from '../../server/links/audiobookshelf.ts'
import { isVolume, putBook } from '../../server/links/komga.ts'

const only = (db: any) => db.all('select w.id,w.kind,e.status from works w join entries e on e.work_id=w.id')
const session = (id: string, minutesAgo: number, more: object = {}) => ({
  id,
  libraryItemId: 'libro',
  mediaType: 'book',
  mediaMetadata: { title: 'La mano izquierda' },
  displayAuthor: 'Ursula K. Le Guin',
  duration: 7200,
  timeListening: 1500,
  currentTime: 1800,
  updatedAt: Date.now() - minutesAgo * 6e4,
  ...more,
})

test('audiobookshelf: anota en orden, espera a lo que sigue sonando y no revive lo borrado', async () => {
  const sessions: any[] = [],
    http = createServer((q, r) => {
      r.setHeader('content-type', 'application/json')
      r.end(JSON.stringify(q.url!.startsWith('/api/me/') ? { sessions } : { mediaProgress: [] }))
    })
  await new Promise<void>(r => http.listen(0, '127.0.0.1', r))
  try {
    const { db } = setup(),
      config = { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, key: 'x'.repeat(20) }
    let cursor = ''
    const sync = () => audiobookshelf.sync({ db, user: 1, config, cursor, save: c => (cursor = c) })
    sessions.push(
      session('sonando', 2),
      session('b', 60, { currentTime: 3600 }),
      session('a', 90),
      session('abrir y cerrar', 95, { timeListening: 5 }),
    )
    await sync()
    const [w] = only(db),
      d = () => L.workDetail(db, 1, w.id)
    assert.deepEqual([w.kind, d().progress.number, d().progress.total, d().eventCount], ['audiobook', 60, 120, 2])
    L.deleteEvent(db, 1, db.get("select id from events where dedupe_key='abs:a'")!.id)
    // Llega tarde lo que se oyó sin conexión hace tres días.
    sessions.push(session('avión', 4320, { currentTime: 600 }))
    await sync()
    assert.deepEqual([d().eventCount, d().progress.number], [2, 60])
  } finally {
    http.close()
  }
})
test('komga: el tomo no se confunde con el capítulo', () => {
  assert.deepEqual(['Berserk v03', 'Berserk Vol. 3', 'Tomo 3', 'Berserk v03 c021', 'Saga 003', 'Nov 5'].map(isVolume), [
    true,
    true,
    true,
    false,
    false,
    false,
  ])
  const { db } = setup(),
    book = (name: string, n: number) => ({
      id: name,
      seriesId: 's',
      seriesTitle: 'Berserk',
      name,
      metadata: { title: name, numberSort: n, authors: [] },
      readProgress: { completed: true, readDate: '2026-12-01T10:00:00Z' },
    }),
    rtl = { metadata: { title: 'Berserk', readingDirection: 'RIGHT_TO_LEFT' } }
  const id = L.saveWork(db, 1, { kind: 'manga', title: 'Berserk', total: 380 })
  L.ensureEntry(db, 1, id)
  L.logEvent(db, 1, id, { number: 20 })
  putBook(db, 1, book('Berserk v03', 3), rtl)
  const d = L.workDetail(db, 1, id)
  assert.deepEqual([d.progress.number, d.eventCount, only(db).length], [20, 2, 1])
  putBook(db, 1, book('Berserk 021', 21), rtl)
  assert.equal(L.workDetail(db, 1, id).progress.number, 21)
})

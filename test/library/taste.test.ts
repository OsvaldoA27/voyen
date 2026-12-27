import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from '../helpers.ts'
import { genresOf } from '../../server/library/taste.ts'
import * as L from '../../server/library/index.ts'
import { stats } from '../../server/library/stats.ts'

test('géneros: cada fuente los nombra distinto y aquí son uno', () => {
  assert.deepEqual(genresOf(['Acción', 'Action & Adventure', 'action']), ['action', 'adventure'])
  assert.deepEqual(genresOf(['Fiction, science fiction, general', 'Sci-Fi & Fantasy', 'hard sci-fi']), [
    'fantasy',
    'scifi',
  ])
  assert.deepEqual(genresOf(['slice_of_life', 'award_winning', 'Readers', 'Fiction', 'Dune (Imaginary place)']), [
    'slice',
  ])
  // "Warsaw" no es guerra ni "prehistory" es historia.
  assert.deepEqual(genresOf(['Warsaw', 'prehistory']), [])
})
test('gustos: por tiempo y por época, sin canales, y promedio solo con tres calificaciones', () => {
  const { db, add } = setup()
  const film = (title: string, year: number, genres: string[], rating: number | null) => {
    const id = add({ kind: 'movie', title, year, genres, runtime: 100 })
    L.logEvent(db, 1, id, { at: '2026-05-01T12:00:00Z' })
    db.run('update entries set rating=? where work_id=?', rating, id)
    return id
  }
  film('A', 1999, ['Drama'], 4)
  film('B', 1994, ['drama', 'Crimen'], 5)
  film('C', 2014, ['Drama'], 3)
  const d = film('D', 2019, [], null)
  L.logEvent(db, 1, add({ kind: 'channel', title: 'Canal', genres: ['Comedy'] }), { at: '2026-05-01T12:00:00Z' })
  const t = stats(db, 1).taste
  assert.deepEqual([t.known, t.works], [3, 4])
  assert.deepEqual(
    t.genres.map(g => [g.genre, g.minutes, g.works, g.rating]),
    [
      ['drama', 300, 3, 4],
      ['crime', 100, 1, null],
    ],
  )
  assert.deepEqual(
    t.decades.map(x => [x.decade, x.works]),
    [
      [2010, 2],
      [1990, 2],
    ],
  )
  assert.equal(stats(db, 1, 2020).taste.works, 0)

  assert.deepEqual([L.nextUnrated(db, 1, []).total, L.nextUnrated(db, 1, []).next?.id], [1, d])
  assert.deepEqual(L.nextUnrated(db, 1, [d]), { total: 0, next: null })
  assert.deepEqual(
    L.library(db, 1, { unrated: true }).items.map(i => i.id),
    [d],
  )
})

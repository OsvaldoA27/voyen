import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseImport, runImport } from '../../server/transfer/importers.ts'
import * as L from '../../server/library/library.ts'
import { setup } from '../helpers.ts'

const pick = (r: ReturnType<typeof parseImport>, ...k: string[]) => r.rows.map(x => k.map(f => (x as any)[f]))

test('hoja de IMDb: tipos, escala de 10 y episodios sueltos fuera', () => {
  const r = parseImport(
    'csv',
    `Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors
tt0816692,9,2024-03-05,Interstellar,Interstellar,https://x,Movie,8.7,169,2014,"Drama, Sci-Fi",1,2014-11-07,Christopher Nolan
tt0903747,10,2024-04-01,Breaking Bad,Breaking Bad,https://x,TV Series,9.5,,2008,Crime,1,2008-01-20,
tt2301451,10,2024-04-02,Breaking Bad: Ozymandias,x,https://x,TV Episode,10,,2013,Crime,1,2013-09-15,
tt1160419,,,Dune,Dune,https://x,Movie,8,155,2021,,1,2021-09-15,Denis Villeneuve`,
  )
  assert.deepEqual(pick(r, 'kind', 'title', 'day', 'rating', 'status', 'event'), [
    ['movie', 'Interstellar', '2024-03-05', 4.5, 'done', true],
    ['tv', 'Breaking Bad', '2024-04-01', 5, 'done', false],
    ['movie', 'Dune', null, null, 'planned', false],
  ])
  assert.deepEqual([r.skipped, r.sheet!.map.date, r.sheet!.needsKind], [1, 'Date Rated', false])
  assert.deepEqual(r.rows[0].externalIds, [{ provider: 'imdb', externalId: 'tt0816692' }])
})
test('hoja de StoryGraph: libros y audiolibros', () => {
  const r = parseImport(
    'csv',
    `Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Star Rating,Review
Piranesi,Susanna Clarke,,978,paperback,read,2024/01/01,2024/02/10,,1,"mysterious, reflective",4.25,Muy bueno
Kindred,Octavia E. Butler,,979,audio,currently-reading,2024/01/01,,,0,,,
Emma,Jane Austen,,980,digital,did-not-finish,2024/01/01,,,0,,,`,
  )
  assert.deepEqual(pick(r, 'kind', 'status', 'rating', 'day'), [
    ['book', 'done', 4.5, '2024-02-10'],
    ['audiobook', 'active', null, null],
    ['book', 'dropped', null, null],
  ])
})
test('hoja propia en español con punto y coma: se importa, y repetir no duplica', () => {
  const text = 'Título;Tipo;Visto;Nota;Temporada;Episodio\nDark;Serie;13/02/2024;8;1;3\nCoco;Película;2/11/2023;10;;\n',
    r = parseImport('csv', text)
  assert.deepEqual([r.dateOrder, r.ambiguous], ['dmy', false])
  const { db } = setup()
  assert.deepEqual(Object.values(runImport(db, 1, r.rows)).slice(0, 3), [2, 0, 2])
  assert.equal(runImport(db, 1, parseImport('csv', text).rows).duplicates, 2)
  const dark = L.library(db, 1, { q: 'dark' }).items[0]
  assert.deepEqual([dark.kind, dark.progress.season, dark.progress.number, dark.rating], ['tv', 1, 3, 4])
})
test('sin columnas conocidas se elige a mano, y una inventada se rechaza', () => {
  const text = 'Cosa,Cuando\nHades,2024-05-01'
  assert.deepEqual(parseImport('csv', text).sheet!.map, { title: 'Cosa' })
  assert.throws(() => parseImport('csv', text, { map: {} }), /columna tiene el título/)
  const r = parseImport('csv', text, { map: { title: 'Cosa', date: 'Cuando' }, kind: 'movie' })
  assert.deepEqual(pick(r, 'title', 'day', 'event'), [['Hades', '2024-05-01', true]])
  assert.throws(() => parseImport('csv', text, { map: { title: 'constructor' } }), /No existe la columna/)
})

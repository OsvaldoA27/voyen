import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from '../helpers.ts'
import { history } from '../../server/library/history.ts'
import * as L from '../../server/library/index.ts'
import { parseImport, runImport } from '../../server/transfer/importers.ts'
import { misread, repairSeries } from '../../server/transfer/repair.ts'
import { readTitle, readTitles } from '../../server/transfer/series.ts'

const short = (t: string) => {
  const r = readTitle(t)
  return r.kind === 'movie' ? 'movie' : [r.title, r.season, r.number, r.label]
}
test('Netflix: lo que está escrito dice si es serie', () => {
  assert.deepEqual(short('Stranger Things: Capítulo cuatro: El cuerpo'), [
    'Stranger Things',
    1,
    4,
    'Capítulo cuatro: El cuerpo',
  ])
  // Con un espacio que no se corta, como llega de Netflix.
  assert.deepEqual(short('Stranger Things: Stranger Things\u00a04: Capítulo dos: La maldición'), [
    'Stranger Things',
    4,
    2,
    'Capítulo dos: La maldición',
  ])
  assert.deepEqual(short('The OA: Parte II: Capítulo 1: Ángel'), ['The OA', 2, 1, 'Capítulo 1: Ángel'])
  assert.deepEqual(short('Gantz: The Second Stage: ¿Hermano?'), ['Gantz', 2, null, '¿Hermano?'])
  assert.deepEqual(short('The Eminence in Shadow: 1st Temporada: La llegada'), [
    'The Eminence in Shadow',
    1,
    null,
    'La llegada',
  ])
  assert.deepEqual(short('No Game No Life: Episodio 10'), ['No Game No Life', 1, 10, 'Episodio 10'])
  for (const film of [
    'It: Capítulo dos',
    'John Wick: Capítulo 4',
    'Kill Bill: Volumen 1',
    'Star Wars: Episodio IV: Una nueva esperanza',
    'Dune: Part Two',
    'EVANGELION:1.11 (NO) ESTÁS SOLO',
    'Roma',
  ])
    assert.equal(short(film), 'movie', film)
})
test('Netflix: lo que se repite en pocos días es una serie; una saga de cine no', () => {
  const rows = (names: string[], day: (i: number) => string) => names.map((text, i) => ({ text, day: day(i) })),
    baki = rows(
      ['Amistad', 'Pickle', 'El latido'].map(x => `Baki-Dou: El samurái: ${x}`),
      i => `2026-03-0${i + 1}`,
    ),
    spider = rows(
      ['Homecoming', 'Lejos de casa', 'Sin camino'].map(x => `Spider-Man: ${x}`),
      i => `2026-0${i + 1}-01`,
    ),
    all = [...baki, ...spider, { text: '007: Spectre', day: '2026-01-01' }]
  const r = readTitles(all)
  assert.deepEqual(r.groups, [
    { title: 'Baki-Dou: El samurái', count: 3, on: true },
    { title: 'Spider-Man', count: 3, on: false },
  ])
  assert.deepEqual(r.list[1], { kind: 'tv', title: 'Baki-Dou: El samurái', season: 1, number: null, label: 'Pickle' })
  // La persona manda.
  const mine = readTitles(all, ['Spider-Man'])
  assert.deepEqual(
    mine.list.map(x => x.kind),
    ['movie', 'movie', 'movie', 'tv', 'tv', 'tv', 'movie'],
  )
})
test('reparar: los episodios guardados como películas pasan a su serie sin perder nada', () => {
  const s = setup(),
    { db } = s,
    names = ['Capítulo uno: Will', 'Capítulo dos: Maple', 'Capítulo tres: Navidad'].map(x => `Stranger Things: ${x}`),
    csv = `Title,Date\n${names.map((n, i) => `"${n}",2025-10-2${i + 1}`).join('\n')}\nRoma,2025-10-30\n`
  // Como los guardaba la 0.3.
  runImport(db, 1, parseImport('netflix', csv, { series: [] }).rows)
  assert.equal(L.library(db, 1, { kind: 'movie' }).total, 4)
  db.run("update entries set rating=4, notes='Qué inicio' where work_id=(select id from works where title=?)", names[0])
  // Una anotada a mano no se toca.
  L.logEvent(db, 1, s.add({ kind: 'movie', title: 'Stranger Things: Capítulo cero: Mío' }), { at: '2025-10-20' })

  assert.deepEqual(misread(db, 1).series, [{ title: 'Stranger Things', count: 3, on: true }])
  assert.deepEqual(repairSeries(db, 1, ['Stranger Things']), { episodes: 3, series: 1 })
  assert.deepEqual(misread(db, 1).series, [])
  assert.equal(L.library(db, 1, { kind: 'movie' }).total, 2)
  const show = L.library(db, 1, { kind: 'tv' }).items[0]
  assert.deepEqual([show.title, show.progress.number, show.progress.seen], ['Stranger Things', 3, 3])
  const first = history(db, 1, { workId: show.id }).items.at(-1)!
  assert.deepEqual(
    [first.day, first.number, first.rating, first.note, first.minutes],
    ['2025-10-21', 1, 4, 'Qué inicio', 45],
  )
  // Volver a traer el mismo archivo no los duplica.
  assert.equal(runImport(db, 1, parseImport('netflix', csv).rows).events, 0)
})

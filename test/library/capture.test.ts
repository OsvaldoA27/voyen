import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eps, setup } from '../helpers.ts'
import {
  capture,
  dismissCapture,
  fromJellyfin,
  fromPlex,
  pending,
  resolveCapture,
} from '../../server/library/capture.ts'
import { norm, similarity, localDay } from '../../server/core/text.ts'

test('normalizar y comparar', () => {
  assert.equal(norm('The Eminence in Shadow!'), 'eminence in shadow')
  assert.equal(norm('Pokémon'), 'pokemon')
  assert.equal(norm('進撃の巨人'), norm('進撃の巨人'))
  assert.equal(norm('!!!'), '!!!')
  assert.ok(similarity('solo leveling', 'solo leveling ragnarok') > 0.6)
  assert.ok(similarity('dark', 'roma') < 0.2)
  assert.equal(localDay('2026-01-01T05:00:00Z', 'America/Mexico_City'), '2025-12-31')
})
test('coincidencia exacta por alias se registra; repetida no cuenta', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'manga', title: 'Attack on Titan', aliases: ['Shingeki no Kyojin'] })
  const c = {
    kind: 'manga',
    title: 'Shingeki no Kyojin',
    number: 12,
    at: '2026-05-01T10:00:00Z',
    url: 'https://x.test/12',
  }
  assert.equal(capture(db, 1, c).status, 'logged')
  assert.equal(capture(db, 1, c).status, 'duplicate')
  assert.equal(capture(db, 1, { ...c, title: 'Attack on Titan', at: '2026-05-01T15:00:00Z' }).status, 'duplicate') // otra vía, mismo capítulo
  assert.equal(prog(id).number, 12)
})
test('la duda va a la bandeja, se agrupa, se resuelve y se aprende', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'manga', title: 'Solo Leveling' })
  for (const n of [1, 2, 3])
    assert.equal(capture(db, 1, { kind: 'manga', title: 'Solo Leveling Manhwa ES', number: n }).status, 'pending')
  const p = pending(db, 1)
  assert.deepEqual([p.length, p[0].count, p[0].suggestions[0].id], [1, 3, id])
  assert.equal(resolveCapture(db, 1, p[0].id, id), 3)
  assert.equal(prog(id).number, 3)
  assert.equal(pending(db, 1).length, 0)
  assert.equal(capture(db, 1, { kind: 'manga', title: 'Solo Leveling Manhwa ES', number: 4 }).status, 'logged')
})
test('ignorar para siempre', () => {
  const { db } = setup()
  capture(db, 1, { kind: 'movie', title: 'Anuncio' })
  dismissCapture(db, 1, pending(db, 1)[0].id, true)
  assert.equal(capture(db, 1, { kind: 'movie', title: 'Anuncio' }).status, 'ignored')
})
test('anime por temporadas no se mezcla con la primera', () => {
  const { db, add, prog } = setup()
  const a = add({ kind: 'anime', title: 'Mob Psycho 100' })
  assert.equal(capture(db, 1, { kind: 'anime', title: 'Mob Psycho 100', season: 2, number: 3 }).status, 'pending')
  const b = add({ kind: 'anime', title: 'Mob Psycho 100 II' })
  resolveCapture(db, 1, pending(db, 1)[0].id, b)
  assert.equal(capture(db, 1, { kind: 'anime', title: 'Mob Psycho 100', season: 2, number: 4 }).workId, b)
  assert.equal(prog(a).seen, 0)
})
test('película y serie del mismo nombre', () => {
  const { db, add } = setup()
  const m = add({ kind: 'movie', title: 'Fargo', year: 1996 }),
    s = add({ kind: 'tv', title: 'Fargo', units: eps(1, 3) })
  assert.equal(capture(db, 1, { kind: 'movie', title: 'Fargo', year: 1996 }).workId, m)
  assert.equal(capture(db, 1, { kind: 'tv', title: 'Fargo', season: 1, number: 1 }).workId, s)
  assert.equal(capture(db, 1, { kind: 'movie', title: 'Fargo', year: 2020 }).status, 'pending')
})
test('YouTube: el canal es la obra y el video no se repite en el día', () => {
  const { db } = setup()
  const c = {
    kind: 'channel',
    title: 'Veritasium',
    label: 'Un video',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3',
    at: '2026-05-01T18:00:00Z',
  }
  assert.equal(capture(db, 1, c).status, 'logged')
  assert.equal(capture(db, 1, { ...c, url: 'https://youtu.be/dQw4w9WgXcQ' }).status, 'duplicate')
  assert.equal(capture(db, 1, { ...c, url: 'https://youtu.be/aaaaaaaaaaa' }).status, 'logged')
})
test('webhooks de Jellyfin y Plex', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'tv', title: 'Dark', units: eps(1, 3) }),
    film = add({ kind: 'movie', title: 'Origen', also: [{ provider: 'imdb', externalId: 'tt1375666' }] })
  const j = fromJellyfin({
    NotificationType: 'PlaybackStop',
    PlayedToCompletion: true,
    ItemType: 'Episode',
    SeriesName: 'Dark',
    Name: 'x',
    SeasonNumber: 1,
    EpisodeNumber: 2,
    DeviceName: 'TV',
    RunTimeTicks: 31200000000,
  })!
  assert.equal(capture(db, 1, j).workId, id)
  assert.equal(prog(id).minutes, 52)
  assert.equal(fromJellyfin({ NotificationType: 'PlaybackStop', PlayedToCompletion: false, ItemType: 'Movie' }), null)
  const p = fromPlex({
    event: 'media.scrobble',
    Metadata: { type: 'movie', title: 'Inception', year: 2010, Guid: [{ id: 'imdb://tt1375666' }] },
    Player: { title: 'Roku' },
  })!
  assert.equal(capture(db, 1, p).workId, film)
  assert.equal(fromPlex({ event: 'media.play' }), null)
})

test('episodio sin temporada: título del episodio, luego la temporada en curso', () => {
  const { db, add } = setup(),
    id = add({
      kind: 'tv',
      title: 'Dark',
      units: [1, 2].flatMap(season => [1, 2].map(number => ({ season, number, title: `T${season} cap ${number}` }))),
    })
  const at = (n: number) => new Date(Date.UTC(2024, 0, n)).toISOString(),
    last = () => {
      const e = db.get('select season,number from events where work_id=? order by id desc limit 1', id)!
      return [e.season, e.number]
    }
  capture(db, 1, { kind: 'tv', title: 'Dark', number: 1, label: 'T2 cap 1', at: at(1) })
  assert.deepEqual(last(), [2, 1])
  capture(db, 1, { kind: 'tv', title: 'Dark', number: 2, at: at(3) })
  assert.deepEqual(last(), [2, 2])
})
test('Jellyfin: un archivo sin metadatos no se pierde', () => {
  const base = { NotificationType: 'PlaybackStop', PlayedToCompletion: true, RunTimeTicks: 0 }
  const e = fromJellyfin({ ...base, ItemType: 'Episode', SeriesName: 'Dark', SeasonNumber: 1, Name: 'Dark S01E02' })!
  assert.deepEqual([e.title, e.season, e.number, e.label], ['Dark', 1, 2, null])
  const f = fromJellyfin({ ...base, ItemType: 'Movie', Name: 'Coco (2017)' })!
  assert.deepEqual([f.title, f.year], ['Coco', 2017])
  const n = fromJellyfin({ ...base, ItemType: 'Episode', SeriesName: 'Dark', Name: 'Especial' })!
  assert.deepEqual([n.season, n.number, n.label], [null, null, 'Especial'])
})

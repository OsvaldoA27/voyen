// Agrega un año de música inventada a la demo, con discos reales.
// Lo llama demo.ts. En una demo ya creada: DATA_DIR=data-demo node scripts/demo-music.ts
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type DB, openDb } from '../server/core/db.ts'
import { type Listen, addListens, hasMusic } from '../server/library/music.ts'

// [artista, disco, canciones, cuánto gusta]
const DISCS: [string, string, string[], number][] = [
  [
    'Natalia Lafourcade',
    'Hasta la raíz',
    ['Hasta la raíz', 'Nunca es suficiente', 'Mi lugar favorito', 'Para qué sufrir'],
    9,
  ],
  ['Café Tacvba', 'Re', ['El ciclón', 'La ingrata', 'Las flores', 'El baile y el salón', 'Esa noche'], 6],
  ['Soda Stereo', 'Canción animal', ['De música ligera', 'Un millón de años luz', 'Té para tres'], 7],
  ['Radiohead', 'In Rainbows', ['15 Step', 'Nude', 'Weird Fishes/Arpeggi', 'Reckoner', 'Jigsaw Falling Into Place'], 8],
  ['Daft Punk', 'Discovery', ['One More Time', 'Digital Love', 'Something About Us', 'Veridis Quo'], 5],
  ['Rosalía', 'Motomami', ['SAOKO', 'CANDY', 'HENTAI', 'LA FAMA'], 5],
  ['Björk', 'Homogenic', ['Jóga', 'Bachelorette', 'Hunter'], 3],
  ['Tame Impala', 'Currents', ['Let It Happen', 'The Less I Know the Better', 'Eventually'], 6],
  ['Gustavo Cerati', 'Bocanada', ['Puente', 'Engaña', 'Tabú'], 4],
  ['Fleetwood Mac', 'Rumours', ['Dreams', 'The Chain', 'Go Your Own Way'], 4],
  ['Zoé', 'Memo Rex Commander y el corazón atómico de la Vía Láctea', ['Vía Láctea', 'No me destruyas', 'Paula'], 3],
  ['Massive Attack', 'Mezzanine', ['Angel', 'Teardrop', 'Inertia Creeps'], 3],
  ['Silvana Estrada', 'Marchita', ['Marchita', 'Te guardo', 'Brindo'], 4],
  ['Nujabes', 'Modal Soul', ['Feather', 'Luv (Sic) Part 3', 'Reflection Eternal'], 4],
]

export function musicDemo(db: DB, userId = 1) {
  if (hasMusic(db, userId)) throw new Error('Esta demo ya tiene música')
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    rows: Listen[] = []
  for (let day = 364; day >= 0; day--) {
    if (rnd() < 0.18) continue
    // El gusto cambia: cada mes hay un disco que suena más.
    const month = Math.floor(day / 30),
      weight = DISCS.map((d, i) => d[3] * (i === (month * 5) % DISCS.length ? 6 : 1) * (month > 9 - (i % 9) ? 0.2 : 1)),
      sum = weight.reduce((a, b) => a + b)
    let at = Date.now() - day * 864e5 - (3 + rnd() * 9) * 36e5
    for (let n = 3 + Math.floor(rnd() * 22); n > 0; n--) {
      let r = rnd() * sum,
        i = 0
      while ((r -= weight[i]) > 0 && i < DISCS.length - 1) i++
      const [artist, album, songs] = DISCS[i],
        seconds = 170 + Math.floor(rnd() * 150)
      rows.push({
        at: new Date(at).toISOString(),
        title: songs[Math.floor(rnd() ** 1.4 * songs.length)],
        artist,
        album,
        seconds,
      })
      at += seconds * 1000
    }
  }
  return addListens(
    db,
    userId,
    rows.filter(r => Date.parse(r.at) < Date.now()),
    'app',
  )
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.env.DATA_DIR
  if (!dir || dir === 'data') throw new Error('Define DATA_DIR con una carpeta distinta a data')
  console.log(musicDemo(openDb(join(dir, 'voyen.db'))))
}

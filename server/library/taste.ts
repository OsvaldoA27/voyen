import { type DB } from '../core/db.ts'

/** Cada fuente nombra los géneros a su modo y en su idioma. Aquí se juntan; lo que no es un género se ignora. */
const GENRES = {
  action: /\b(accion|action)\b/,
  adventure: /\b(aventuras?|adventure)\b/,
  animation: /\b(animacion|animation)\b/,
  biography: /\b(biografia|biograph(y|ical)|memoirs?)\b/,
  comedy: /\b(comedias?|comedy|humou?r)\b/,
  crime: /\b(crimen|crime|detective|policiac[ao])\b/,
  documentary: /\b(documental|documentary)\b/,
  drama: /\bdrama\b/,
  family: /\b(familia|family|infantil|kids|children)\b/,
  fantasy: /\b(fantasia|fantasy|isekai)\b/,
  history: /\b(historia|history|historical|historico)\b/,
  horror: /\b(terror|horror)\b/,
  music: /\b(musica|music|musical)\b/,
  mystery: /\b(misterio|mystery)\b/,
  psychological: /\b(psicologico|psychological)\b/,
  reality: /\breality\b/,
  romance: /\b(romance|romantic[ao]?)\b/,
  scifi: /\b(ciencia ficcion|science fiction|sci fi|mecha)\b/,
  slice: /\b(slice of life|vida cotidiana)\b/,
  sports: /\b(deportes?|sports?)\b/,
  supernatural: /\b(sobrenatural|supernatural)\b/,
  thriller: /\b(suspenso|suspense|thriller)\b/,
  war: /\b(belic[ao]|guerra|war)\b/,
  western: /\bwestern\b/,
}
export type Genre = keyof typeof GENRES

export function genresOf(raw: string[]): Genre[] {
  const text = raw.map(g =>
    g
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z]+/g, ' '),
  )
  return (Object.keys(GENRES) as Genre[]).filter(k => text.some(t => GENRES[k].test(t)))
}

/** Un canal o un video suelto no tiene género ni época. */
const LOOSE = "('channel','video','podcast')"

/** Qué géneros y qué épocas pesan más. Una obra de dos géneros cuenta en los dos. */
export function taste(db: DB, userId: number, from?: string, to?: string) {
  const rows = db.all(
    `select w.genres, w.year, e.rating, sum(v.minutes) minutes from events v join works w on w.id=v.work_id
    join entries e on e.work_id=v.work_id and e.user_id=v.user_id
    where v.user_id=? and w.kind not in ${LOOSE}${from ? ' and v.day between ? and ?' : ''} group by w.id`,
    userId,
    ...(from ? [from, to!] : []),
  )
  const by = new Map<Genre, { minutes: number; works: number; stars: number[] }>(),
    decades = new Map<number, number>()
  let known = 0
  for (const r of rows) {
    const list = genresOf(JSON.parse(r.genres))
    if (list.length) known++
    for (const g of list) {
      const x = by.get(g) ?? { minutes: 0, works: 0, stars: [] }
      x.minutes += r.minutes
      x.works++
      if (r.rating != null) x.stars.push(r.rating)
      by.set(g, x)
    }
    if (r.year) {
      const d = Math.floor(r.year / 10) * 10
      decades.set(d, (decades.get(d) ?? 0) + 1)
    }
  }
  return {
    works: rows.length,
    known,
    genres: [...by]
      .map(([genre, x]) => ({
        genre,
        minutes: x.minutes,
        works: x.works,
        // Con una o dos calificaciones el promedio no dice nada.
        rating: x.stars.length >= 3 ? x.stars.reduce((a, b) => a + b, 0) / x.stars.length : null,
      }))
      .sort((a, b) => b.minutes - a.minutes || b.works - a.works)
      .slice(0, 10),
    decades: [...decades].map(([decade, works]) => ({ decade, works })).sort((a, b) => b.decade - a.decade),
  }
}

import { norm } from '../core/text.ts'

/**
 * Netflix entrega "Serie: lo que sea: Episodio" en un solo texto y no dice si era una película. Primero se mira lo
 * que está escrito ("Temporada 2", "Capítulo cuatro") y luego lo que se repite: veinte títulos que empiezan igual
 * son una serie.
 */
export type Named = {
  kind: 'movie' | 'tv'
  title: string
  season?: number
  number?: number | null
  label?: string
}
export type Group = { title: string; count: number; on: boolean }

const WORDS = [
  'uno|una|one|i|primera?|first|1st',
  'dos|two|ii|segund[oa]|second|2nd',
  'tres|three|iii|tercer[oa]?|third|3rd',
  'cuatro|four|iv|cuart[oa]|fourth|4th',
  'cinco|five|v|quint[oa]|fifth|5th',
  'seis|six|vi|sext[oa]|sixth|6th',
  'siete|seven|vii|septim[oa]|seventh|7th',
  'ocho|eight|viii|octav[oa]|eighth|8th',
  'nueve|nine|ix|noven[oa]|ninth|9th',
  'diez|ten|x|decim[oa]|tenth|10th',
  'once|eleven',
  'doce|twelve',
  'trece|thirteen',
  'catorce|fourteen',
  'quince|fifteen',
].map(w => new RegExp(`^(?:${w})$`))
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
const count = (s: string) => (/^\d{1,4}$/.test(s) ? +s : WORDS.findIndex(w => w.test(s)) + 1 || null)

const SEASON = /^(?:season|temporada|part|parte|volume|volumen|book|libro|series) (\S+)$/,
  // "The First Stage", "1st Temporada".
  ORDINAL = /^(?:the |la |el )?(\S+) (?:season|temporada|stage|etapa|part|parte)$/,
  ONLY = /^(?:limited series|miniserie|serie limitada)$/,
  EPISODE = /^(?:episode|episodio) (\S+)$/,
  CHAPTER = /^(?:chapter|capitulo) (\S+)$/

// Entre las palabras a veces hay espacios que no se cortan: se ven igual y no lo son.
const parts = (t: string) => t.replace(/\s+/g, ' ').trim().split(/: /)
const seasonIn = (seg: string) => {
  const s = plain(seg)
  return ONLY.test(s) ? 1 : count((SEASON.exec(s) ?? ORDINAL.exec(s))?.[1] ?? '')
}
const numberIn = (seg: string) => count((EPISODE.exec(plain(seg)) ?? CHAPTER.exec(plain(seg)))?.[1] ?? '')

/** Lo que dice el propio texto. "Kill Bill: Volumen 1" y "It: Capítulo dos" no traen nada después: son películas. */
export function readTitle(text: string): Named {
  const seg = parts(text),
    from = (i: number) => seg.slice(i).join(': ')
  for (let i = 1; i < seg.length - 1; i++) {
    const season = seasonIn(seg[i])
    if (season)
      return {
        kind: 'tv',
        title: seg.slice(0, i).join(': '),
        season,
        number: numberIn(seg[i + 1]),
        label: from(i + 1),
      }
  }
  for (let i = 1; i < seg.length; i++) {
    const number = numberIn(seg[i])
    // Con romanos es una película: "Star Wars: Episodio IV: Una nueva esperanza".
    if (!number || /\b[ivx]+$/i.test(seg[i]) || (i === seg.length - 1 && !EPISODE.test(plain(seg[i])))) continue
    // "Stranger Things: Stranger Things 4: Capítulo dos": la temporada va pegada al nombre.
    const again = i > 1 && /^(.+) (\d{1,2})$/.exec(seg[i - 1]),
      named = again && norm(again[1]) === norm(seg[i - 2])
    return {
      kind: 'tv',
      title: seg.slice(0, named ? i - 1 : i).join(': '),
      season: named ? +again[2] : 1,
      number,
      label: from(i),
    }
  }
  return { kind: 'movie', title: text }
}

const DAY = 864e5
/** Tres vistas en cuatro días. Una saga de películas también se repite, pero no a ese ritmo. */
const together = (days: number[]) => {
  const d = [...days].sort((a, b) => a - b)
  return d.some((x, i) => i >= 2 && x - d[i - 2] <= 3 * DAY)
}

/**
 * Clasifica todos los títulos juntos. `series` son los nombres que la persona aceptó como serie; sin decirlo, se
 * toman los que se vieron seguidos. Devuelve también los grupos, para que pueda corregirlos.
 */
export function readTitles(list: { text: string; day: string | null }[], series?: string[]) {
  const read = list.map(x => readTitle(x.text)),
    by = new Map<string, { title: string; texts: Set<string>; days: number[] }>(),
    prefixes = (t: string) => {
      const seg = parts(t)
      return seg.slice(1).map((_, i) => seg.slice(0, i + 1).join(': '))
    }
  list.forEach((x, i) => {
    if (read[i].kind === 'tv') return
    for (const p of prefixes(x.text)) {
      const g = by.get(norm(p)) ?? { title: p, texts: new Set<string>(), days: [] }
      if (!g.texts.has(x.text) && x.day) g.days.push(Date.parse(x.day))
      g.texts.add(x.text)
      by.set(norm(p), g)
    }
  })
  // El nombre más largo que se repite: "Baki-Dou: El samurái invencible", no solo "Baki-Dou".
  const groupOf = (t: string) =>
    prefixes(t)
      .reverse()
      .map(p => by.get(norm(p))!)
      .find(g => g.texts.size >= 3)
  const groups = new Map<string, Group>(),
    add = (title: string, on: boolean) => {
      const k = norm(title),
        g = groups.get(k) ?? { title, count: 0, on: series ? series.some(s => norm(s) === k) : on }
      g.count++
      groups.set(k, g)
      return g.on
    }
  const out = list.map((x, i): Named => {
    const r = read[i]
    if (r.kind === 'tv') return add(r.title, true) ? r : { kind: 'movie', title: x.text }
    const g = groupOf(x.text)
    if (!g || !add(g.title, together(g.days))) return r
    return {
      kind: 'tv',
      title: g.title,
      season: 1,
      number: null,
      label: parts(x.text).slice(parts(g.title).length).join(': '),
    }
  })
  return { list: out, groups: [...groups.values()].sort((a, b) => b.count - a.count) }
}

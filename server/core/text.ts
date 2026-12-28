// Normaliza un título para compararlo: sin acentos, signos ni artículo inicial.
export function norm(s: string) {
  const base = s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  return base.replace(/^(the|a|an|el|la|los|las) (?=.)/, '') || base || s.trim().toLowerCase()
}

const grams = (s: string) => {
  const p = `  ${s} `,
    g = new Set<string>()
  for (let i = 0; i < p.length - 2; i++) g.add(p.slice(i, i + 3))
  return g
}
// Parecido de 0 a 1 por trigramas (coeficiente de Dice).
export function similarity(a: string, b: string) {
  const x = grams(a),
    y = grams(b)
  let n = 0
  for (const g of x) if (y.has(g)) n++
  return (2 * n) / (x.size + y.size)
}

// Crear el formato cuesta mucho más que usarlo, y una importación lo pide cien mil veces.
const days = new Map<string, Intl.DateTimeFormat>()
// Día local (AAAA-MM-DD) de un instante en la zona del usuario.
export function localDay(iso: string, tz: string) {
  let f = days.get(tz)
  if (!f)
    days.set(
      tz,
      (f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })),
    )
  return f.format(new Date(iso))
}
export const validTz = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Avanza una sola vez por el texto: con una expresión regular, miles de `<` sin cerrar detienen el proceso. */
function dropTags(s: string) {
  let out = '',
    i = 0
  for (;;) {
    const a = s.indexOf('<', i),
      b = a < 0 ? -1 : s.indexOf('>', a)
    if (b < 0) return out + s.slice(i)
    out += s.slice(i, a)
    i = b + 1
  }
}
export const stripHtml = (s?: string | null) =>
  s
    ? dropTags(s.replace(/<br\s*\/?>|<\/p>/gi, '\n'))
        .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (_, d, h, n) =>
          n
            ? ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' } as Record<string, string>)[
                n.toLowerCase()
              ]
            : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))),
        )
        .trim()
    : null

// Una fecha sin hora se guarda a mediodía local, para que no cambie de día.
export function noonOf(day: string, tz: string) {
  for (const h of ['12', '00', '23']) {
    const iso = `${day}T${h}:00:00.000Z`
    if (localDay(iso, tz) === day) return iso
  }
  return `${day}T12:00:00.000Z`
}
/** "2026-12-01 21:30:00" en el reloj de una zona, como instante. */
export function zoned(local: string, tz: string) {
  const want = Date.parse(`${local.replace(' ', 'T')}Z`)
  if (Number.isNaN(want)) return null
  const clock = (ms: number) => Date.parse(new Date(ms).toLocaleString('sv', { timeZone: tz }).replace(' ', 'T') + 'Z')
  // Dos pasos: el primero puede caer al otro lado de un cambio de horario.
  let t = want - (clock(want) - want)
  t -= clock(t) - want
  return new Date(t).toISOString()
}
/** El instante que manda un cliente. Leer una fecha sola como medianoche UTC la movería al día anterior en América. */
export const instantOf = (at: string, tz: string) =>
  /^\d{4}-\d\d-\d\d$/.test(at) ? noonOf(at, tz) : new Date(at).toISOString()

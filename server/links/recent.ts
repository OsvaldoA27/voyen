/** El teléfono puede entregar días después lo que oíste sin conexión, con su fecha original. En segundos. */
const LATE = 7 * 86400

/**
 * Hasta dónde se leyó un historial. Se vuelve a mirar la última semana por lo que llegó tarde,
 * y se recuerda lo ya leído de esos días: si borraste una canción, no debe volver.
 */
export function recentCursor(cursor: string) {
  const { top, seen } = (cursor ? JSON.parse(cursor) : { top: 0, seen: [] }) as { top: number; seen: number[] },
    known = new Set(seen)
  let last = top
  return {
    from: Math.max(0, top - LATE),
    fresh: (at: number) => !known.has(at),
    /** Lo marca como leído y devuelve el cursor que hay que guardar. */
    add(ats: number[]) {
      for (const a of ats) {
        known.add(a)
        if (a > last) last = a
      }
      return JSON.stringify({ top: last, seen: [...known].filter(a => a > last - LATE) })
    },
  }
}

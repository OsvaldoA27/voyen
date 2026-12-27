import { getLang, t } from './i18n.ts'

// ---------- Formato ----------
const loc = () => (getLang() === 'es' ? 'es-MX' : 'en-US')
export const nf = (n: number, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d }).format(n)
export const hours = (m: number) => (m < 60 ? `${nf(m)} min` : `${nf(m / 60, m < 600 ? 1 : 0)} h`)
export const money = (n: number, c: string) =>
  new Intl.NumberFormat(loc(), { style: 'currency', currency: c }).format(n)
/** Sin fecha, o con una que no existe, no se escribe nada. */
export const dateOf = (
  d: string,
  o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' },
) =>
  Number.isNaN(Date.parse(d))
    ? ''
    : new Intl.DateTimeFormat(loc(), { ...o, ...(d.length === 10 ? { timeZone: 'UTC' } : {}) }).format(new Date(d))
export const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
}
export const dayName = (d: string) => {
  const n = Math.round((Date.parse(today()) - Date.parse(d)) / 864e5)
  if (n === 0) return t('Hoy', 'Today')
  if (n === 1) return t('Ayer', 'Yesterday')
  if (n === -1) return t('Mañana', 'Tomorrow')
  if (n < 0 && n > -7) return cap(dateOf(d, { weekday: 'long' }))
  return cap(
    dateOf(d, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}),
    }),
  )
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Cuánto cambió frente a antes. Con menos de una hora de base, el porcentaje no dice nada. */
export function trend(now: number, before: number | null) {
  if (!before || before < 60) return ''
  const p = Math.round((now / before - 1) * 100)
  if (Math.abs(p) < 5) return t('igual que antes', 'same as before')
  return p > 0
    ? t(`${nf(p)}% más que antes`, `${nf(p)}% more than before`)
    : t(`${nf(-p)}% menos que antes`, `${nf(-p)}% less than before`)
}
/** Junta por día lo que ya viene ordenado. */
export function byDay<T extends { day: string }>(list: T[]) {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(x.day, [...(m.get(x.day) ?? []), x])
  return [...m]
}

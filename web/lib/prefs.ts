import { useSyncExternalStore } from 'react'
import { getLang, setLang } from './i18n.ts'
import { setTheme } from './theme.ts'

// Tema e idioma antes de iniciar sesión. Con sesión mandan los de la cuenta.
const subs = new Set<() => void>()
const read = () => `${getLang()}|${localStorage.theme ?? 'auto'}`
export function changePrefs(p: { lang?: 'es' | 'en'; theme?: string }) {
  if (p.lang) setLang(p.lang)
  if (p.theme) setTheme(p.theme)
  subs.forEach(f => f())
}
/** Vuelve a dibujar a quien lo use cuando cambian el tema o el idioma. */
export function usePrefs() {
  const [lang, theme] = useSyncExternalStore(f => (subs.add(f), () => void subs.delete(f)), read).split('|')
  return { lang, theme }
}
export const isDark = (theme: string) =>
  theme === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark'

import { useMe } from './session.ts'

/** El título de un episodio que aún no ves puede contar la historia. Devuelve qué enseñar en su lugar. */
export function useEpisodeTitle() {
  const hide = !!useMe()?.settings.hideTitles
  return (title: string | null | undefined, seen = false) => (hide && !seen ? null : title || null)
}

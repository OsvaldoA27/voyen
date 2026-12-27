import { t } from './i18n.ts'

type K = { slug: string; mode: string; label?: string; plural?: string; unit?: string }
let customKinds: K[] = []
export const setKinds = (k: K[]) => {
  customKinds = k
}
// Sin sesión no llegan los tipos: solo el de las series cambia cómo se escribe el avance.
export const kindMode = (s: string) => customKinds.find(k => k.slug === s)?.mode ?? (s === 'tv' ? 'episodes' : 'once')
const KIND: Record<string, () => [one: string, many: string, unit: string, short: string, verb: string]> = {
  movie: () => [t('Película', 'Movie'), t('Películas', 'Movies'), '', '', t('Ya la vi', 'Watched it')],
  tv: () => [t('Serie', 'TV show'), t('Series', 'TV shows'), t('episodio', 'episode'), 'E', t('Ya vi', 'Watched')],
  anime: () => ['Anime', 'Anime', t('episodio', 'episode'), 'E', t('Ya vi', 'Watched')],
  manga: () => ['Manga', 'Manga', t('capítulo', 'chapter'), t('Cap. ', 'Ch. '), t('Ya leí', 'Read')],
  novel: () => [
    t('Novela web', 'Web novel'),
    t('Novelas web', 'Web novels'),
    t('capítulo', 'chapter'),
    t('Cap. ', 'Ch. '),
    t('Ya leí', 'Read'),
  ],
  book: () => [
    t('Libro', 'Book'),
    t('Libros', 'Books'),
    t('página', 'page'),
    t('Pág. ', 'P. '),
    t('Anotar página', 'Log page'),
  ],
  audiobook: () => [
    t('Audiolibro', 'Audiobook'),
    t('Audiolibros', 'Audiobooks'),
    t('minuto', 'minute'),
    'Min. ',
    t('Anotar minuto', 'Log minute'),
  ],
  comic: () => [t('Cómic', 'Comic'), t('Cómics', 'Comics'), t('número', 'issue'), '#', t('Ya leí', 'Read')],
  channel: () => [t('Canal', 'Channel'), t('Canales', 'Channels'), t('video', 'video'), '', t('Ya vi', 'Watched')],
  video: () => ['Video', 'Videos', '', '', t('Ya lo vi', 'Watched it')],
  podcast: () => ['Podcast', 'Podcasts', t('episodio', 'episode'), 'E', t('Ya oí', 'Listened to')],
  game: () => [t('Juego', 'Game'), t('Juegos', 'Games'), t('sesión', 'session'), '', t('Anotar sesión', 'Log session')],
}
/** Nombre, plural, unidad, prefijo corto y verbo de cada tipo. */
export const kindWords = (s: string) => {
  const c = customKinds.find(k => k.slug === s && k.label)
  return (
    (Object.hasOwn(KIND, s) ? KIND[s]() : null) ?? [
      c?.label ?? s,
      c?.plural ?? s,
      c?.unit ?? '',
      '',
      t('Registrar', 'Log'),
    ]
  )
}
export const kindName = (s: string) => kindWords(s)[0]
export const kindPlural = (s: string) => kindWords(s)[1]
export const kindUnit = (s: string) => kindWords(s)[2]

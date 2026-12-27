import type { Genre } from '../../server/library/taste.ts'
import { t } from './i18n.ts'

const NAMES: Record<Genre, [string, string]> = {
  action: ['Acción', 'Action'],
  adventure: ['Aventura', 'Adventure'],
  animation: ['Animación', 'Animation'],
  biography: ['Biografía', 'Biography'],
  comedy: ['Comedia', 'Comedy'],
  crime: ['Crimen', 'Crime'],
  documentary: ['Documental', 'Documentary'],
  drama: ['Drama', 'Drama'],
  family: ['Familia', 'Family'],
  fantasy: ['Fantasía', 'Fantasy'],
  history: ['Historia', 'History'],
  horror: ['Terror', 'Horror'],
  music: ['Música', 'Music'],
  mystery: ['Misterio', 'Mystery'],
  psychological: ['Psicológico', 'Psychological'],
  reality: ['Reality', 'Reality'],
  romance: ['Romance', 'Romance'],
  scifi: ['Ciencia ficción', 'Science fiction'],
  slice: ['Vida cotidiana', 'Slice of life'],
  sports: ['Deportes', 'Sports'],
  supernatural: ['Sobrenatural', 'Supernatural'],
  thriller: ['Suspenso', 'Thriller'],
  war: ['Guerra', 'War'],
  western: ['Western', 'Western'],
}
export const genreName = (g: Genre) => t(...NAMES[g])

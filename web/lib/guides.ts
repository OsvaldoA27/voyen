import { useSyncExternalStore } from 'react'
import { api, qc } from './api.ts'
import { t } from './i18n.ts'
import type { Me } from './types.ts'

/** Un paso señala el elemento con `data-guide={at}`. Sin `at` va al centro; si el elemento no se ve, se salta. */
export type Step = { at?: string; title: string; text: string }
type Guide = {
  /** Se abre sola la primera vez que se entra. Reservado para lo que no se entiende sin explicación. */
  auto?: boolean
  steps: () => Step[]
}
/**
 * Una entrada por módulo. Para agregar una: escribe los pasos aquí, marca los elementos con `data-guide`
 * y pon `<Tour id="..." />` en la pantalla, donde ya estén cargados sus datos.
 */
export const GUIDES = {
  inicio: {
    auto: true,
    steps: () => [
      {
        title: t('Voyen recuerda en qué vas', 'Voyen remembers where you left off'),
        text: t('Estas son las partes que más vas a usar.', 'These are the parts you will use the most.'),
      },
      {
        at: '/buscar',
        title: t('Busca y agrega', 'Search and add'),
        text: t(
          'Series, películas, manga, libros, juegos o podcasts. También puedes pegar el enlace de un video.',
          'Series, movies, manga, books, games or podcasts. You can also paste a video link.',
        ),
      },
      {
        at: '/biblioteca',
        title: t('Todo queda en tu biblioteca', 'Everything stays in your library'),
        text: t(
          'Filtra por tipo, estado o plataforma, y arma listas.',
          'Filter by type, status or platform, and make lists.',
        ),
      },
      {
        at: '/por-confirmar',
        title: t('Lo que llega solo', 'What arrives on its own'),
        text: t(
          'La extensión, Plex y Jellyfin anotan por ti. Si un título no queda claro, te espera aquí.',
          'The extension, Plex and Jellyfin log for you. When a title is unclear, it waits here.',
        ),
      },
      {
        at: 'cuenta',
        title: t('Tu cuenta', 'Your account'),
        text: t(
          'Aquí está tu perfil, el cierre de sesión y esta guía, por si quieres repetirla.',
          'Your profile, sign out and this guide, in case you want to see it again.',
        ),
      },
    ],
  },
  obra: {
    auto: true,
    steps: () => [
      {
        at: 'avance',
        title: t('Este es tu avance', 'This is your progress'),
        text: t(
          'Anota lo que sigue con un toque. Si te equivocas, puedes deshacerlo.',
          'Log what comes next with one tap. If you make a mistake, you can undo it.',
        ),
      },
      {
        at: 'detalles',
        title: t('Con fecha, lugar y notas', 'With date, place and notes'),
        text: t(
          'Úsalo para algo que viste otro día o para varios capítulos a la vez.',
          'Use it for something you watched another day or for several chapters at once.',
        ),
      },
      {
        at: 'opciones',
        title: t('Más opciones', 'More options'),
        text: t(
          'Agrega la obra a una lista, corrige sus datos o empieza de nuevo.',
          'Add the title to a list, fix its details or start over.',
        ),
      },
    ],
  },
  biblioteca: {
    steps: () => [
      {
        at: 'vistas',
        title: t('Cambia la vista', 'Change the view'),
        text: t(
          'Ve tus obras juntas, en listas, por plataforma o por saga.',
          'See your titles together, in lists, by platform or by saga.',
        ),
      },
      {
        at: 'filtros',
        title: t('Encuentra rápido', 'Find it fast'),
        text: t(
          'Combina tipo, estado y orden. La dirección guarda los filtros, así que puedes marcarla como favorita.',
          'Combine type, status and order. The address keeps the filters, so you can bookmark it.',
        ),
      },
    ],
  },
  hoy: {
    steps: () => [
      {
        at: 'filtros',
        title: t('Di cuánto tiempo tienes', 'Say how much time you have'),
        text: t('Solo aparece lo que cabe en ese rato.', 'Only what fits in that time appears.'),
      },
      {
        at: 'elegir',
        title: t('Deja que elija', 'Let it choose'),
        text: t('Escoge al azar entre tus pendientes.', 'Picks at random from your list.'),
      },
    ],
  },
} satisfies Record<string, Guide>
export type GuideId = keyof typeof GUIDES

// La pantalla dice qué guía tiene; el menú de cuenta la pide sin saber en qué pantalla está.
let state: { here: GuideId | null; open: GuideId | null } = { here: null, open: null }
const subs = new Set<() => void>(),
  set = (s: Partial<typeof state>) => {
    state = { ...state, ...s }
    subs.forEach(f => f())
  }
export const useGuides = () =>
  useSyncExternalStore(
    f => (
      subs.add(f),
      () => {
        subs.delete(f)
      }
    ),
    () => state,
  )
export const openGuide = (id: GuideId) => set({ open: id })
export const closeGuide = () => set({ open: null })
export const enterGuide = (id: GuideId) => {
  set({ here: id })
  return () => set({ here: null, open: null })
}

/** Lo que este perfil ya vio o descartó. Se guarda en el servidor: no se repite en cada equipo. */
export const seen = (me: Me, id: string) => !!me.settings.guides?.includes(id)
export async function markSeen(id: string) {
  const me = qc.getQueryData<Me>(['me'])
  if (!me || seen(me, id)) return
  const guides = [...(me.settings.guides ?? []), id]
  qc.setQueryData<Me>(['me'], { ...me, settings: { ...me.settings, guides } })
  // Sin conexión no pasa nada: se vuelve a ofrecer la próxima vez.
  await api('/me/settings', 'PATCH', { guides }).catch(() => {})
}

import type { home } from '../../../server/library/library.ts'
import { Checklist } from '../ui/Checklist.tsx'
import { markSeen, seen } from '../../lib/guides.ts'
import { t } from '../../lib/i18n.ts'
import { useMe } from '../../lib/session.ts'

const ID = 'primeros-pasos'
export type Start = ReturnType<typeof home>['start']
/** Falso cuando ya no hay nada que ofrecer: perfil con tiempo, lista terminada o descartada. */
export function useFirstSteps(start: Start | undefined) {
  const me = useMe()
  if (!me || !start || seen(me, ID)) return null
  const tasks = [
    {
      title: t('Agrega algo que estés viendo o leyendo', 'Add something you are watching or reading'),
      text: t('Búscalo por título.', 'Look it up by title.'),
      href: '/buscar',
      done: start.added,
    },
    {
      title: t('Anota tu avance', 'Log your progress'),
      text: t('Abre una obra y marca hasta dónde vas.', 'Open a title and mark how far you are.'),
      href: '/biblioteca',
      done: start.logged,
    },
    // Un perfil infantil no importa ni crea accesos.
    ...(me.role === 'child'
      ? []
      : [
          {
            title: t('Trae tu historial', 'Bring your history'),
            text: t(
              'Netflix, YouTube, Spotify, Letterboxd, Goodreads, Trakt o una hoja CSV.',
              'Netflix, YouTube, Spotify, Letterboxd, Goodreads, Trakt or a CSV sheet.',
            ),
            href: '/ajustes?ver=datos',
            done: start.imported,
          },
          {
            title: t('Deja que se anote solo', 'Let it log on its own'),
            text: t(
              'Conecta la extensión, tus servidores o tu música.',
              'Connect the extension, your servers or your music.',
            ),
            href: '/ajustes?ver=conexiones',
            done: start.connected,
          },
        ]),
  ]
  return tasks.every(x => x.done) ? null : tasks
}
export const FirstSteps = ({ start }: { start: Start }) => {
  const tasks = useFirstSteps(start)
  return tasks && <Checklist title={t('Primeros pasos', 'First steps')} tasks={tasks} close={() => markSeen(ID)} />
}

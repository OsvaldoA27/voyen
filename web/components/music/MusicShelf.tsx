import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import type { music } from '../../../server/library/music.ts'
import { DiscTile } from './MusicList.tsx'
import { Shelf } from '../ui/Shelf.tsx'
import { api } from '../../lib/api.ts'
import { t } from '../../lib/i18n.ts'

/** Los discos del mes en Inicio. Es también la entrada a Música desde el teléfono. */
export function MusicShelf() {
  const m = useQuery<ReturnType<typeof music>>({
    queryKey: ['music', '30', ''],
    queryFn: () => api('/music?period=30'),
    staleTime: 3e5,
  }).data
  if (!m?.topAlbums.length) return null
  return (
    <Shelf
      title={t('Lo que más suena', 'On repeat')}
      more={
        <Link className="link" href="/musica">
          {t('Ver tu música', 'See your music')}
        </Link>
      }
    >
      {m.topAlbums.map(a => (
        <li key={a.id}>
          <DiscTile a={a} />
        </li>
      ))}
    </Shelf>
  )
}

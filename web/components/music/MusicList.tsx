import { Link } from 'wouter'
import { DotsThree } from '@phosphor-icons/react'
import type { recent } from '../../../server/library/music.ts'
import { Cover } from '../work/Cover.tsx'
import { Menu } from '../ui/Menu.tsx'
import { api, refresh } from '../../lib/api.ts'
import { dateOf } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

export const artistUrl = (name: string) => `/musica?artista=${encodeURIComponent(name)}`
export const albumCover = (id: number | null, has: unknown) => (id && has ? `/api/albums/${id}/cover` : null)
export type Heard = ReturnType<typeof recent>['items'][number]

export function ListenRow({ l }: { l: Heard }) {
  const [busy, act] = useAct()
  const remove = (all: boolean) =>
    act(async () => {
      await api(`/music/listens/${l.id}${all ? '?all=1' : ''}`, 'DELETE')
      refresh()
      toast(all ? t('Canción quitada', 'Song removed') : t('Registro quitado', 'Entry removed'))
    })
  return (
    <li className="log">
      <Cover src={albumCover(l.albumId, l.cover)} kind="music" size="sm wide" />
      <div className="grow">
        <h3>{l.title}</h3>
        <p className="soft small">
          <Link href={artistUrl(l.artist)}>{l.artist}</Link>
        </p>
        <p className="muted small">
          {[dateOf(l.at, { hour: 'numeric', minute: '2-digit' }), l.album].filter(Boolean).join(' · ')}
        </p>
      </div>
      <Menu
        className="btn quiet icon"
        label={t(`Opciones de ${l.title}`, `Options for ${l.title}`)}
        face={<DotsThree size={24} weight="bold" />}
      >
        <button className="btn quiet" disabled={busy} onClick={() => remove(false)}>
          {t('Quitar este registro', 'Remove this entry')}
        </button>
        <button className="btn quiet danger" disabled={busy} onClick={() => remove(true)}>
          {t('Quitar todas las veces que sonó', 'Remove every play of this song')}
        </button>
      </Menu>
    </li>
  )
}
export type Disc = { id: number; title: string; artist: string; plays: number; cover: unknown }
export const DiscTile = ({ a }: { a: Disc }) => (
  <Link href={artistUrl(a.artist)} className="tile disc">
    <Cover src={albumCover(a.id, a.cover)} kind="music" size="wide" />
    <div>
      <b>{a.title}</b>
      <span className="muted small">{a.artist}</span>
      <span className="muted small num">
        {t(a.plays === 1 ? '1 vez' : `${a.plays} veces`, a.plays === 1 ? '1 play' : `${a.plays} plays`)}
      </span>
    </div>
  </Link>
)

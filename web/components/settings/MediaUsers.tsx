import { useQuery } from '@tanstack/react-query'
import type { MediaUser } from '../../../server/links/media.ts'
import { Select } from '../ui/Select.tsx'
import { api } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { useProfiles } from '../../lib/profile.ts'

/** De quién es cada usuario de Plex o Jellyfin. Se enseña cuando ya llegó alguno. */
export function MediaUsers({ meId }: { meId: number }) {
  const q = useQuery<MediaUser[]>({ queryKey: ['media-users'], queryFn: () => api('/media-users') }),
    people = useProfiles().data ?? [],
    [busy, act] = useAct()
  if (!q.data?.length) return null
  return (
    <section>
      <h2>{t('Quién ve en Plex y Jellyfin', 'Who watches on Plex and Jellyfin')}</h2>
      <p className="soft">
        {t(
          'Estos usuarios han enviado algo. Di a qué diario va lo de cada uno.',
          'These users have sent something. Choose which diary each one goes to.',
        )}
      </p>
      {q.data.map(u => (
        <Select
          key={u.source + u.name}
          label={`${u.name}, ${u.source === 'plex' ? 'Plex' : 'Jellyfin'}`}
          value={String(u.profile ?? meId)}
          disabled={busy}
          onPick={v =>
            act(async () => {
              await api('/media-users', 'PUT', { source: u.source, name: u.name, profile: +v })
              await q.refetch()
            })
          }
          options={[
            ...people.map(p => [String(p.id), p.name] as const),
            ['0', t('No registrar', 'Do not log')] as const,
          ]}
        />
      ))}
    </section>
  )
}

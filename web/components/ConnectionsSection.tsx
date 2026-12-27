import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Confirm } from './Modal.tsx'
import { Field } from './fields.tsx'
import { api } from '../lib/api.ts'
import { dateOf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { formData } from '../lib/form.ts'

export function ConnectionsSection() {
  const q = useQuery<{ id: number; name: string; createdAt: string; lastUsedAt: string | null }[]>({
      queryKey: ['tokens'],
      queryFn: () => api('/tokens'),
    }),
    [fresh, setFresh] = useState<{ token: string; name: string } | null>(null),
    [busy, act] = useAct(),
    [del, setDel] = useState<number | null>(null)
  return (
    <section id="conexiones">
      <h2>{t('Conexiones', 'Connections')}</h2>
      <p className="soft">
        {t(
          'Crea un acceso para la extensión del navegador, Plex, Jellyfin o tus propios programas.',
          'Create access for the browser extension, Plex, Jellyfin or your own programs.',
        )}
      </p>
      <form
        className="row wrap"
        style={{ alignItems: 'end' }}
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            const r = await api('/tokens', 'POST', { name: d.name })
            setFresh({ token: r.token, name: d.name })
            f.reset()
            q.refetch()
          })
        }}
      >
        <div className="grow">
          <Field label={t('Nombre', 'Name')}>
            <input
              className="input"
              name="name"
              required
              maxLength={60}
              placeholder={t('Extensión de Chrome', 'Chrome extension')}
            />
          </Field>
        </div>
        <button className="btn" disabled={busy}>
          {t('Crear acceso', 'Create access')}
        </button>
      </form>
      {fresh && (
        <div className="panel" role="status">
          <p>
            <b>{fresh.name}</b>. {t('Cópialo ahora: no se vuelve a mostrar.', 'Copy it now: it is not shown again.')}
          </p>
          <div>
            <p className="legend">{t('Extensión y API', 'Extension and API')}</p>
            <code className="code">{fresh.token}</code>
          </div>
          <div>
            <p className="legend">Jellyfin (plugin Webhook, Playback Stop, Send All Properties)</p>
            <code className="code">
              {location.origin}/api/hooks/jellyfin?token={fresh.token}
            </code>
          </div>
          <div>
            <p className="legend">Plex (Plex Pass)</p>
            <code className="code">
              {location.origin}/api/hooks/plex?token={fresh.token}
            </code>
          </div>
        </div>
      )}
      {!!q.data?.length && (
        <table>
          <tbody>
            {q.data.map(k => (
              <tr key={k.id}>
                <td>
                  {k.name}
                  <div className="muted small">
                    {k.lastUsedAt
                      ? t(`Usado: ${dateOf(k.lastUsedAt)}`, `Used: ${dateOf(k.lastUsedAt)}`)
                      : t('Sin usar', 'Not used')}
                  </div>
                </td>
                <td className="r">
                  <button
                    className="btn quiet small"
                    aria-label={t(`Revocar ${k.name}`, `Revoke ${k.name}`)}
                    onClick={() => setDel(k.id)}
                  >
                    {t('Revocar', 'Revoke')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {del && (
        <Confirm
          title={t('¿Revocar este acceso?', 'Revoke this access?')}
          text={t('Lo que lo use dejará de registrar.', 'Anything using it will stop logging.')}
          action={t('Revocar', 'Revoke')}
          close={() => setDel(null)}
          run={async () => {
            await api(`/tokens/${del}`, 'DELETE')
            q.refetch()
          }}
        />
      )}
    </section>
  )
}

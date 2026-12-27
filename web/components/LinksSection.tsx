import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { LinkInfo } from '../../server/links.ts'
import { Chips } from './Chips.tsx'
import { Confirm } from './Modal.tsx'
import { Field, PasswordField } from './fields.tsx'
import { api, qc, refresh } from '../lib/api.ts'
import { dateOf } from '../lib/format.ts'
import { formData } from '../lib/form.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { useMe } from '../lib/session.ts'

type FieldDef = { name: string; label: string; secret?: boolean; url?: string }
/** Cómo se presenta cada servicio de `server/links/`. */
const SERVICES: Record<string, { name: string; admin?: boolean; help: () => string; fields: () => FieldDef[] }> = {
  listenbrainz: {
    name: 'ListenBrainz',
    help: () =>
      t(
        'Gratis y abierto. En listenbrainz.org, Settings, Connect services, puedes enlazar tu cuenta de Spotify: lo que oigas ahí llega aquí solo.',
        'Free and open. On listenbrainz.org, Settings, Connect services, you can link your Spotify account: what you play there arrives here on its own.',
      ),
    fields: () => [{ name: 'user', label: t('Usuario de ListenBrainz', 'ListenBrainz user') }],
  },
  lastfm: {
    name: 'Last.fm',
    help: () =>
      t(
        'Crea una clave gratuita en last.fm/api/account/create. El historial completo llega por partes.',
        'Create a free key at last.fm/api/account/create. The full history arrives in parts.',
      ),
    fields: () => [
      { name: 'user', label: t('Usuario de Last.fm', 'Last.fm user') },
      { name: 'key', label: t('Clave de API', 'API key'), secret: true },
    ],
  },
}

/** Cuentas y servidores que Voyen lee cada 15 minutos. */
export function LinksSection({ kinds, title, about }: { kinds: string[]; title: string; about: string }) {
  const me = useMe(),
    can = kinds.filter(k => me?.role === 'admin' || !SERVICES[k].admin),
    [kind, setKind] = useState(can[0]),
    [del, setDel] = useState<LinkInfo | null>(null),
    [busy, act] = useAct()
  const q = useQuery<LinkInfo[]>({
    queryKey: ['links'],
    queryFn: async () => {
      const l = await api<LinkInfo[]>('/links'),
        was = qc.getQueryData<LinkInfo[]>(['links'])
      // Terminó una lectura: lo que se ve en pantalla ya cambió.
      if (was?.some(x => x.running && !l.find(y => y.id === x.id)?.running)) {
        refresh()
        qc.invalidateQueries({ queryKey: ['me'] })
      }
      return l
    },
    refetchInterval: x => (x.state.data?.some(l => l.running) ? 2000 : false),
  })
  if (!can.length) return null
  const mine = q.data?.filter(l => kinds.includes(l.kind)) ?? [],
    s = SERVICES[kind]
  return (
    <div className="stack">
      <div>
        <h3>{title}</h3>
        <p className="soft">{about}</p>
      </div>
      {!!mine.length && (
        <table>
          <tbody>
            {mine.map(l => (
              <tr key={l.id}>
                <td>
                  {SERVICES[l.kind].name}, {l.name}
                  <div className={`small ${l.error ? 'bad' : 'muted'}`} role="status">
                    {l.running
                      ? t('Leyendo', 'Reading')
                      : (l.error ??
                        (l.syncedAt
                          ? t(
                              `Al día: ${dateOf(l.syncedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`,
                              `Up to date: ${dateOf(l.syncedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`,
                            )
                          : t('En espera', 'Waiting')))}
                  </div>
                </td>
                <td className="r">
                  <button
                    className="btn quiet small"
                    disabled={busy || l.running}
                    aria-label={t(`Leer ahora ${l.name}`, `Read ${l.name} now`)}
                    onClick={() =>
                      act(async () => {
                        await api(`/links/${l.id}/sync`, 'POST', {})
                        await q.refetch()
                      })
                    }
                  >
                    {t('Leer ahora', 'Read now')}
                  </button>
                  <button
                    className="btn quiet small"
                    aria-label={t(`Quitar ${l.name}`, `Remove ${l.name}`)}
                    onClick={() => setDel(l)}
                  >
                    {t('Quitar', 'Remove')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {can.length > 1 && (
        <Chips label={title} value={kind} onPick={setKind} options={can.map(k => [k, SERVICES[k].name] as const)} />
      )}
      <p className="soft small">{s.help()}</p>
      <form
        key={kind}
        className="fields"
        style={{ alignItems: 'end' }}
        onSubmit={e => {
          const f = e.currentTarget,
            config = formData(e)
          act(async () => {
            await api('/links', 'POST', { kind, config })
            f.reset()
            await q.refetch()
          })
        }}
      >
        {s.fields().map(f =>
          f.secret ? (
            <PasswordField key={f.name} label={f.label} name={f.name} required autoComplete="off" />
          ) : (
            <Field key={f.name} label={f.label}>
              <input
                className="input"
                name={f.name}
                required
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                type={f.url ? 'url' : 'text'}
                placeholder={f.url}
              />
            </Field>
          ),
        )}
        <button className="btn" disabled={busy}>
          {busy ? t('Comprobando', 'Checking') : t('Conectar', 'Connect')}
        </button>
      </form>
      {del && (
        <Confirm
          title={t(`¿Quitar ${del.name}?`, `Remove ${del.name}?`)}
          text={t('Lo que ya se anotó se queda.', 'What was already logged stays.')}
          action={t('Quitar', 'Remove')}
          close={() => setDel(null)}
          run={async () => {
            await api(`/links/${del.id}`, 'DELETE')
            await q.refetch()
          }}
        />
      )}
    </div>
  )
}

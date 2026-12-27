import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { LinkInfo } from '../../../server/links/index.ts'
import { Chips } from '../ui/Chips.tsx'
import { Confirm } from '../ui/Modal.tsx'
import { Field, PasswordField } from '../ui/fields.tsx'
import { api, qc, refresh } from '../../lib/api.ts'
import { dateOf } from '../../lib/format.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { useMe } from '../../lib/session.ts'

type FieldDef = { name: string; label: string; secret?: boolean; url?: string; hint?: string }
const server = (example: string) => (): FieldDef[] => [
  { name: 'url', label: t('Dirección del servidor', 'Server address'), url: example },
  { name: 'key', label: t('Clave de API', 'API key'), secret: true },
]
const login = (example: string) => (): FieldDef[] => [
  { name: 'url', label: t('Dirección del servidor', 'Server address'), url: example },
  { name: 'user', label: t('Usuario', 'User') },
  { name: 'key', label: t('Contraseña', 'Password'), secret: true },
]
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
  audiobookshelf: {
    name: 'Audiobookshelf',
    admin: true,
    help: () =>
      t(
        'Anota cada sesión de tus audiolibros con el minuto en que quedaste, y los episodios de podcast que terminas. En Audiobookshelf, crea la clave en Ajustes, Claves de API.',
        'Logs every audiobook session with the minute you stopped at, and the podcast episodes you finish. In Audiobookshelf, create the key in Settings, API Keys.',
      ),
    fields: server('http://192.168.1.10:13378'),
  },
  komga: {
    name: 'Komga',
    admin: true,
    help: () =>
      t(
        'Anota cada número, tomo o capítulo que terminas. En Komga, crea la clave en Mi cuenta, Claves de API.',
        'Logs every issue, volume or chapter you finish. In Komga, create the key in My account, API Keys.',
      ),
    fields: server('http://192.168.1.10:25600'),
  },
  kodi: {
    name: 'Kodi',
    admin: true,
    help: () =>
      t(
        'Anota las películas y episodios de su biblioteca que ya viste. En Kodi, activa Ajustes, Servicios, Control, Permitir control remoto por HTTP.',
        'Logs the movies and episodes in its library that you have watched. In Kodi, turn on Settings, Services, Control, Allow remote control via HTTP.',
      ),
    fields: login('http://192.168.1.10:8080'),
  },
  jellyfin: {
    name: 'Jellyfin',
    admin: true,
    help: () =>
      t(
        'Este va al revés: marca como visto en Jellyfin lo que ya anotaste en Voyen, también lo de antes. Nunca desmarca. Lo que tengas sin fecha queda allá con la de hoy. En Jellyfin, crea la clave en Panel, Claves de API.',
        'This one goes the other way: it marks as played in Jellyfin what you already logged in Voyen, including past items. It never unmarks. Anything without a date gets today there. In Jellyfin, create the key in Dashboard, API Keys.',
      ),
    fields: () => [
      { name: 'url', label: t('Dirección del servidor', 'Server address'), url: 'http://192.168.1.10:8096' },
      { name: 'user', label: t('Usuario de Jellyfin', 'Jellyfin user') },
      { name: 'key', label: t('Clave de API', 'API key'), secret: true },
    ],
  },
  gpodder: {
    name: 'GPodder',
    admin: true,
    help: () =>
      t(
        'Anota los episodios que terminas en AntennaPod, gPodder y otras apps que guardan su avance en oPodSync o gpodder.net.',
        'Logs the episodes you finish in AntennaPod, gPodder and other apps that keep their progress on oPodSync or gpodder.net.',
      ),
    fields: login('https://gpodder.net'),
  },
  steam: {
    name: 'Steam',
    help: () =>
      t(
        'Las horas que ya llevas entran sin fecha, y después cada sesión con la suya. Lo que nunca has jugado no se agrega. Pon públicos los detalles de los juegos en la privacidad de tu perfil. Crea la clave en steamcommunity.com/dev/apikey, con localhost como dominio.',
        'The hours you already have come in without a date, then each session with its own. Games you never played are not added. Set game details to public in your profile privacy. Create the key at steamcommunity.com/dev/apikey, with localhost as the domain.',
      ),
    fields: () => [
      { name: 'user', label: t('Tu perfil de Steam', 'Your Steam profile'), hint: 'steamcommunity.com/id/...' },
      { name: 'key', label: t('Clave de API', 'API key'), secret: true },
    ],
  },
  stremio: {
    name: 'Stremio',
    help: () =>
      t(
        'Las películas y episodios que Stremio marca como vistos, aunque los veas en la tele. Tu contraseña se usa una vez para abrir sesión y no se guarda. Lo que ya habías visto entra sin fecha, salvo lo último de cada obra.',
        'The movies and episodes Stremio marks as watched, even when you watch on TV. Your password is used once to sign in and is not stored. What you had already watched comes in without a date, except the latest of each title.',
      ),
    fields: () => [
      { name: 'email', label: t('Correo de Stremio', 'Stremio email') },
      { name: 'password', label: t('Contraseña', 'Password'), secret: true },
    ],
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
    queryFn: () => api('/links'),
    refetchInterval: x => (x.state.data?.some(l => l.running) ? 1000 : false),
  })
  // Al terminar una lectura, lo que se ve en pantalla ya cambió.
  const running = !!q.data?.some(l => l.running),
    was = useRef(false)
  useEffect(() => {
    if (was.current && !running) {
      refresh()
      qc.invalidateQueries({ queryKey: ['me'] })
    }
    was.current = running
  }, [running])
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
                placeholder={f.url ?? f.hint}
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

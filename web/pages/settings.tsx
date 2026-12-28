import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'wouter'
import { CaretRight } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import type { stats } from '../../server/library/stats.ts'
import { Confirm } from '../components/ui/Modal.tsx'
import { Field, PasswordField } from '../components/ui/fields.tsx'
import { External } from '../components/ui/External.tsx'
import { ServerSection } from '../components/settings/ServerSection.tsx'
import { NoticesSection } from '../components/settings/NoticesSection.tsx'
import { LangSelect, Select, ThemeSelect } from '../components/ui/Select.tsx'
import { api, qc, refresh } from '../lib/api.ts'
import { money, nf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { toast } from '../lib/toast.ts'
import { type Me } from '../lib/types.ts'
import { formData } from '../lib/form.ts'
import { AssistantChanges, AssistantSection } from '../components/settings/AssistantSection.tsx'
import { Chips } from '../components/ui/Chips.tsx'
import { Tick } from '../components/ui/Tick.tsx'
import { LinksSection } from '../components/settings/LinksSection.tsx'
import { MusicSection } from '../components/settings/MusicSection.tsx'
import { ConnectionsSection } from '../components/settings/ConnectionsSection.tsx'
import { Household, MyProfile, SharingAtHome } from '../components/settings/ProfilesSection.tsx'
import { PublicPageSection } from '../components/settings/PublicPageSection.tsx'
import { MediaUsers } from '../components/settings/MediaUsers.tsx'
import { SharesSection } from '../components/social/ShareDialog.tsx'
import { CloseAccount } from '../components/settings/CloseAccount.tsx'
import { useHosted, useSession } from '../lib/session.ts'
import { signOut } from '../lib/profile.ts'
import { ImportSection } from '../components/settings/ImportSection.tsx'

type Tab = '' | 'perfil' | 'conexiones' | 'asistente' | 'datos' | 'cuenta'

export default function Settings({ me }: { me: Me }) {
  const [sp, setSp] = useSearchParams(),
    child = me.role === 'child',
    state = useSession().data,
    hosted = !!state?.hosted,
    all = [
      ['', 'General'],
      ['perfil', t('Perfil', 'Profile')],
      ['conexiones', t('Conexiones', 'Connections')],
      ['asistente', t('Asistente de IA', 'AI assistant')],
      ['datos', t('Tus datos', 'Your data')],
      [
        'cuenta',
        me.role === 'admin' && !hosted ? t('Cuenta y servidor', 'Account and server') : t('Cuenta', 'Account'),
      ],
    ] as const,
    // Un perfil infantil solo ve lo que puede usar.
    tabs = child ? all.slice(0, 2) : all,
    tab = (tabs.find(([k]) => k === sp.get('ver'))?.[0] ?? '') as Tab
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [tab])
  return (
    <div className="page">
      <h1>{t('Ajustes', 'Settings')}</h1>
      <Chips<Tab>
        label={t('Apartado', 'Section')}
        value={tab}
        options={tabs}
        onPick={k => setSp(k ? { ver: k } : {}, { replace: true })}
      />
      <div className="settings" key={tab}>
        {tab === '' && (
          <>
            <General me={me} />
            {!child && (
              <>
                <Subs />
                <Kinds me={me} />
              </>
            )}
          </>
        )}
        {tab === 'perfil' && (
          <>
            <MyProfile me={me} />
            {!child && <PublicPageSection />}
            {me.profiles > 1 && <SharingAtHome me={me} />}
            {me.role === 'admin' && <Household me={me} home={!!state?.home} />}
          </>
        )}
        {tab === 'conexiones' && (
          <>
            <Tmdb me={me} />
            <NoticesSection me={me} />
            <ConnectionsSection />
            <MusicSection />
            {!child && (
              <section>
                <h2>{t('Juegos, películas y series', 'Games, movies and shows')}</h2>
                <LinksSection
                  kinds={['steam', 'stremio']}
                  title={t('Desde una cuenta', 'From an account')}
                  about={t('Voyen la lee cada 15 minutos.', 'Voyen reads it every 15 minutes.')}
                />
              </section>
            )}
            {me.role === 'admin' && !hosted && (
              <section>
                <h2>{t('Tus servidores', 'Your servers')}</h2>
                <LinksSection
                  kinds={['audiobookshelf', 'komga', 'kodi', 'gpodder', 'jellyfin']}
                  title={t('Lo que ves, oyes y lees en casa', 'What you watch, hear and read at home')}
                  about={t(
                    'Se revisan cada 15 minutos. Lo que tengas ahí y no aquí se agrega solo.',
                    'Checked every 15 minutes. What you have there and not here is added on its own.',
                  )}
                />
              </section>
            )}
            {me.role === 'admin' && me.profiles > 1 && <MediaUsers meId={me.id} />}
          </>
        )}
        {tab === 'asistente' && (
          <>
            <AssistantSection />
            <AssistantChanges />
          </>
        )}
        {tab === 'datos' && (
          <>
            <ImportSection />
            <SharesSection />
            <Data />
          </>
        )}
        {tab === 'cuenta' && (
          <>
            <Account me={me} />
            <ServerSection me={me} />
            {hosted && me.role === 'admin' && <CloseAccount />}
            <Sources me={me} />
          </>
        )}
      </div>
    </div>
  )
}
const Sources = ({ me }: { me: Me }) => (
  <section>
    <h2>{t('Fuentes de datos', 'Data sources')}</h2>
    <ul className="stack small soft" style={{ gap: 8 }}>
      {me.credits.map(c => (
        <li key={c.url}>
          <External href={c.url}>{c.text}</External>
        </li>
      ))}
    </ul>
  </section>
)
/** Los formularios que se usan una vez quedan plegados: la página enseña lo que ya tienes. */
const Fold = ({ label, children }: { label: string; children: ReactNode }) => (
  <details className="fold">
    <summary>
      <CaretRight className="caret" size={16} aria-hidden />
      {label}
    </summary>
    {children}
  </details>
)
const save = async (b: object) => {
  await api('/me/settings', 'PATCH', b)
  await qc.invalidateQueries({ queryKey: ['me'] })
  qc.removeQueries({ queryKey: ['search'] })
}
function General({ me }: { me: Me }) {
  const [, act] = useAct(),
    s = me.settings,
    zones = Intl.supportedValuesOf('timeZone')
  return (
    <section>
      <h2>{t('Apariencia y región', 'Appearance and region')}</h2>
      <div className="fields">
        <ThemeSelect value={s.theme} onPick={theme => act(() => save({ theme }))} />
        <LangSelect value={s.lang} onPick={lang => act(() => save({ lang }))} />
        <Select
          label={t('País', 'Country')}
          value={s.region}
          onPick={region => act(() => save({ region }))}
          options={['MX', 'AR', 'CL', 'CO', 'ES', 'PE', 'US', 'UY', 'BR', 'EC', 'GT', 'CR', 'GB', 'CA'].map(
            r => [r, new Intl.DisplayNames([s.lang], { type: 'region' }).of(r)!] as const,
          )}
        />
        <Select
          label={t('Zona horaria', 'Time zone')}
          value={s.tz}
          onPick={tz => act(() => save({ tz }))}
          options={(zones.includes(s.tz) ? zones : [s.tz, ...zones])
            .map(
              z =>
                [
                  z,
                  z
                    .replace(/^[^/]+\//, '')
                    .replaceAll('/', ', ')
                    .replaceAll('_', ' '),
                ] as const,
            )
            .sort((a, b) => a[1].localeCompare(b[1]))}
        />
      </div>
      <p className="muted small">
        {t('La zona horaria se aplica a los registros nuevos.', 'The time zone applies to new entries.')}
      </p>
      <Tick
        label={t('Ocultar el título de los episodios que no he visto', 'Hide titles of episodes I have not seen')}
        checked={!!s.hideTitles}
        save={hideTitles => save({ hideTitles })}
      />
    </section>
  )
}
function Tmdb({ me }: { me: Me }) {
  const [busy, act] = useAct()
  return (
    <section>
      <h2>{t('Cine y series con TMDB', 'Movies and shows with TMDB')}</h2>
      <p className="soft">
        {me.hasTmdb
          ? t(
              'Activo. Películas y series usan TMDB, con títulos en tu idioma y dónde verlas.',
              'Active. Movies and shows use TMDB, with titles in your language and where to watch.',
            )
          : t(
              'Opcional y gratis. Agrega títulos en español, mejores portadas y en qué plataforma está cada cosa.',
              'Optional and free. Adds localized titles, better covers and which platform has each title.',
            )}{' '}
        <External href="https://www.themoviedb.org/settings/api">{t('Conseguir clave', 'Get a key')}</External>
      </p>
      <form
        className="row wrap"
        style={{ alignItems: 'end' }}
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            await save({ tmdbKey: d.key })
            f.reset()
            if (d.key) await api('/me/tmdb-test', 'POST', {})
            toast(d.key ? t('Clave guardada y comprobada', 'Key saved and checked') : t('Clave borrada', 'Key removed'))
          })
        }}
      >
        <div className="grow">
          <PasswordField
            label={t('Clave de API', 'API key')}
            name="key"
            autoComplete="off"
            placeholder={me.hasTmdb ? t('Guardada. Deja vacío para borrarla', 'Saved. Leave empty to remove it') : ''}
          />
        </div>
        <button className="btn" disabled={busy}>
          {t('Guardar', 'Save')}
        </button>
      </form>
    </section>
  )
}
function Subs() {
  const q = useQuery<ReturnType<typeof stats>>({ queryKey: ['stats', ''], queryFn: () => api('/stats') }),
    [busy, act] = useAct()
  return (
    <section id="suscripciones">
      <h2>{t('Suscripciones', 'Subscriptions')}</h2>
      <p className="soft">
        {t(
          'Usa el mismo nombre que pones en "Dónde" al registrar.',
          'Use the same name you enter under "Where" when logging.',
        )}
      </p>
      {!!q.data?.subscriptions.length && (
        <table>
          <tbody>
            {q.data.subscriptions.map(s => (
              <tr key={s.id}>
                <td>{s.platform}</td>
                <td className="r num">{money(s.price, s.currency)}</td>
                <td className="r">
                  <button
                    className="btn quiet small"
                    aria-label={t(`Quitar ${s.platform}`, `Remove ${s.platform}`)}
                    onClick={() =>
                      act(async () => {
                        await api(`/subscriptions/${s.id}`, 'DELETE')
                        refresh()
                      })
                    }
                  >
                    {t('Quitar', 'Remove')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Fold label={t('Agregar suscripción', 'Add subscription')}>
        <form
          onSubmit={e => {
            const f = e.currentTarget,
              d = formData(e)
            act(async () => {
              await api('/subscriptions', 'POST', {
                platform: d.platform,
                price: +d.price,
                currency: d.currency.toUpperCase(),
              })
              f.reset()
              refresh()
            })
          }}
          className="fields"
          style={{ alignItems: 'end' }}
        >
          <Field label={t('Plataforma', 'Platform')}>
            <input className="input" name="platform" required maxLength={80} />
          </Field>
          <Field label={t('Precio al mes', 'Price per month')}>
            <input className="input" name="price" type="number" min={0} step="0.01" required />
          </Field>
          <Field label={t('Moneda', 'Currency')}>
            <input className="input" name="currency" defaultValue="MXN" required pattern="[A-Za-z]{3}" />
          </Field>
          <button className="btn" disabled={busy}>
            {t('Agregar', 'Add')}
          </button>
        </form>
      </Fold>
    </section>
  )
}
function Kinds({ me }: { me: Me }) {
  const [busy, act] = useAct(),
    mine = me.kinds.filter(k => k.custom),
    again = () => qc.invalidateQueries({ queryKey: ['me'] })
  return (
    <section>
      <h2>{t('Tipos propios', 'Your own types')}</h2>
      <p className="soft">
        {t(
          'Para lo que no existe aquí: teatro, conciertos, cursos, museos.',
          'For what is not here: theater, concerts, courses, museums.',
        )}
      </p>
      {!!mine.length && (
        <table>
          <tbody>
            {mine.map(k => (
              <tr key={k.slug}>
                <td>{k.plural}</td>
                <td className="r">
                  <button
                    className="btn quiet small"
                    aria-label={t(`Quitar ${k.plural}`, `Remove ${k.plural}`)}
                    onClick={() =>
                      act(async () => {
                        await api(`/kinds/${k.slug}`, 'DELETE')
                        again()
                      })
                    }
                  >
                    {t('Quitar', 'Remove')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Fold label={t('Crear un tipo', 'Create a type')}>
        <form
          onSubmit={e => {
            const f = e.currentTarget,
              d = formData(e)
            act(async () => {
              await api('/kinds', 'POST', { ...d, minutes: +d.minutes })
              f.reset()
              again()
            })
          }}
          className="fields"
          style={{ alignItems: 'end' }}
        >
          <Field label={t('Nombre', 'Name')}>
            <input
              className="input"
              name="label"
              required
              minLength={2}
              maxLength={30}
              placeholder={t('Concierto', 'Concert')}
            />
          </Field>
          <Field label={t('En plural', 'Plural')}>
            <input
              className="input"
              name="plural"
              required
              minLength={2}
              maxLength={30}
              placeholder={t('Conciertos', 'Concerts')}
            />
          </Field>
          <Select
            label={t('Se mide por', 'Measured by')}
            name="mode"
            options={[
              ['once', t('Una sola vez', 'Just once')],
              ['count', t('Partes numeradas', 'Numbered parts')],
              ['time', t('Tiempo', 'Time')],
            ]}
          />
          <Field label={t('Nombre de cada parte', 'Name of each part')}>
            <input className="input" name="unit" maxLength={20} placeholder={t('lección', 'lesson')} />
          </Field>
          <Field label={t('Minutos aproximados', 'Approximate minutes')}>
            <input className="input" name="minutes" type="number" min={1} max={1000} defaultValue={60} required />
          </Field>
          <button className="btn" disabled={busy}>
            {t('Crear', 'Create')}
          </button>
        </form>
      </Fold>
    </section>
  )
}
function Data() {
  const hosted = useHosted()
  const [file, setFile] = useState<unknown>(null)
  return (
    <section>
      <h2>{t('Tus datos', 'Your data')}</h2>
      <p className="soft">
        {hosted
          ? t(
              'El servidor conserva copias de los últimos tres días. Descarga la tuya de vez en cuando.',
              'The server keeps copies of the last three days. Download your own from time to time.',
            )
          : t(
              'Voyen guarda una copia diaria y conserva las últimas siete en la carpeta de datos.',
              'Voyen keeps a daily copy and the last seven in the data folder.',
            )}
      </p>
      <div className="row wrap">
        <a className="btn" href="/api/export.json" download>
          {t('Descargar todo', 'Download everything')}
        </a>
        <a className="btn" href="/api/export.csv" download>
          {t('Descargar tabla CSV', 'Download CSV table')}
        </a>
      </div>
      <Field label={t('Restaurar desde un archivo de Voyen', 'Restore from a Voyen file')}>
        <input
          className="input"
          type="file"
          accept=".json"
          onChange={async e => {
            const f = e.target.files?.[0]
            if (f)
              try {
                setFile(JSON.parse(await f.text()))
              } catch {
                toast(t('El archivo no es válido', 'The file is not valid'), undefined, true)
              }
          }}
        />
      </Field>
      {!!file && (
        <Confirm
          title={t('¿Reemplazar tu biblioteca?', 'Replace your library?')}
          text={t(
            'Se borra lo que hay ahora y queda lo del archivo. Antes se guarda una copia en la carpeta de datos.',
            'What is here now is deleted and replaced by the file. A copy is saved in the data folder first.',
          )}
          action={t('Reemplazar', 'Replace')}
          close={() => setFile(null)}
          run={async () => {
            const r = await api('/restore', 'POST', file)
            refresh()
            toast(t(`Restauradas ${nf(r.works)} obras`, `${nf(r.works)} titles restored`))
          }}
        />
      )}
    </section>
  )
}
function Account({ me }: { me: Me }) {
  const [busy, act] = useAct()
  return (
    <section>
      <h2>{t('Cuenta', 'Account')}</h2>
      <form
        className="stack"
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            await api('/me/password', 'POST', d)
            f.reset()
            toast(
              t('Contraseña cambiada. Se cerraron las demás sesiones', 'Password changed. Other sessions were closed'),
            )
          })
        }}
      >
        <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
        <div className="fields">
          <PasswordField
            label={t('Contraseña actual', 'Current password')}
            name="current"
            required
            autoComplete="current-password"
          />
          <PasswordField
            label={t('Nueva, 10 caracteres o más', 'New, 10 characters or more')}
            name="next"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </div>
        <div className="row wrap">
          <button className="btn" disabled={busy}>
            {t('Cambiar contraseña', 'Change password')}
          </button>
          <button type="button" className="btn quiet" onClick={() => act(signOut)}>
            {t('Cerrar sesión', 'Sign out')}
          </button>
        </div>
      </form>
    </section>
  )
}

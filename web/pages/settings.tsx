import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { stats } from '../../server/stats.ts'
import { Confirm } from '../components/Modal.tsx'
import { Field, PasswordField } from '../components/fields.tsx'
import { api, qc, refresh } from '../lib/api.ts'
import { money, nf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { toast } from '../lib/toast.ts'
import { type Me } from '../lib/types.ts'
import { formData } from '../lib/form.ts'
import { ConnectionsSection } from '../components/ConnectionsSection.tsx'
import { ImportSection } from '../components/ImportSection.tsx'

export default function Settings({ me }: { me: Me }) {
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  return (
    <div className="page">
      <h1>{t('Ajustes', 'Settings')}</h1>
      <div className="settings">
        <General me={me} />
        <Tmdb me={me} />
        <ConnectionsSection />
        <ImportSection />
        <Subs />
        <Kinds me={me} />
        <Data />
        <Account me={me} />
        <section>
          <h2>{t('Fuentes de datos', 'Data sources')}</h2>
          <ul className="stack small soft" style={{ gap: 8 }}>
            {me.credits.map(c => (
              <li key={c.url}>
                <a className="link" href={c.url} target="_blank" rel="noreferrer">
                  {c.text}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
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
        <Field label={t('Tema', 'Theme')}>
          <select className="input" value={s.theme} onChange={e => act(() => save({ theme: e.target.value }))}>
            <option value="auto">{t('Como el sistema', 'Match system')}</option>
            <option value="light">{t('Claro', 'Light')}</option>
            <option value="dark">{t('Oscuro', 'Dark')}</option>
          </select>
        </Field>
        <Field label={t('Idioma', 'Language')}>
          <select className="input" value={s.lang} onChange={e => act(() => save({ lang: e.target.value }))}>
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </Field>
        <Field label={t('País', 'Country')}>
          <select className="input" value={s.region} onChange={e => act(() => save({ region: e.target.value }))}>
            {['MX', 'AR', 'CL', 'CO', 'ES', 'PE', 'US', 'UY', 'BR', 'EC', 'GT', 'CR', 'GB', 'CA'].map(r => (
              <option key={r} value={r}>
                {new Intl.DisplayNames([s.lang], { type: 'region' }).of(r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Zona horaria', 'Time zone')}>
          <select className="input" value={s.tz} onChange={e => act(() => save({ tz: e.target.value }))}>
            {(zones.includes(s.tz) ? zones : [s.tz, ...zones]).map(z => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </Field>
      </div>
      <p className="muted small">
        {t('La zona horaria se aplica a los registros nuevos.', 'The time zone applies to new entries.')}
      </p>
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
        <a className="link" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
          {t('Conseguir clave', 'Get a key')}
        </a>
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
            toast(d.key ? t('Clave guardada', 'Key saved') : t('Clave borrada', 'Key removed'))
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
        <Field label={t('Se mide por', 'Measured by')}>
          <select className="input" name="mode">
            <option value="once">{t('Una sola vez', 'Just once')}</option>
            <option value="count">{t('Partes numeradas', 'Numbered parts')}</option>
            <option value="time">{t('Tiempo', 'Time')}</option>
          </select>
        </Field>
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
    </section>
  )
}
function Data() {
  const [file, setFile] = useState<unknown>(null)
  return (
    <section>
      <h2>{t('Tus datos', 'Your data')}</h2>
      <p className="soft">
        {t(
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
          <button
            type="button"
            className="btn quiet"
            onClick={() =>
              act(async () => {
                await api('/logout', 'POST', {})
                navigator.serviceWorker?.controller?.postMessage('clear')
                qc.clear()
                location.href = '/'
              })
            }
          >
            {t('Cerrar sesión', 'Sign out')}
          </button>
        </div>
      </form>
    </section>
  )
}

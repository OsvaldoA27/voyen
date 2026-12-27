import { kindPlural } from '../lib/kinds.ts'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Books, Check } from '@phosphor-icons/react'
import { Field, PasswordField } from './fields.tsx'
import { api, refresh } from '../lib/api.ts'
import { dateOf, nf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { posLabel } from '../lib/progress.ts'
import { useMe } from '../lib/session.ts'
import { toast } from '../lib/toast.ts'

const HELP: Record<string, () => [string, string, string]> = {
  netflix: () => [
    'Netflix',
    '.csv',
    t(
      'En Netflix: Cuenta, tu perfil, Actividad de visualización, Descargar todo.',
      'On Netflix: Account, your profile, Viewing activity, Download all.',
    ),
  ],
  youtube: () => [
    'YouTube',
    '.json',
    t(
      'En takeout.google.com elige solo YouTube, historial, y cambia el formato de HTML a JSON. Sube watch-history.json.',
      'On takeout.google.com choose only YouTube, history, and change the format from HTML to JSON. Upload watch-history.json.',
    ),
  ],
  letterboxd: () => [
    'Letterboxd',
    '.csv',
    t(
      'En Letterboxd: Settings, Data, Export. Sube diary.csv y luego watched.csv.',
      'On Letterboxd: Settings, Data, Export. Upload diary.csv and then watched.csv.',
    ),
  ],
  trakt: () => [
    'Trakt',
    '.json',
    t(
      'En Trakt: Settings, Data, Export. Descomprime el archivo y sube primero el historial; luego las calificaciones y la lista de pendientes.',
      'On Trakt: Settings, Data, Export. Unzip the file and upload the history first, then the ratings and the watchlist.',
    ),
  ],
  jellyfin: () => [
    'Jellyfin',
    '',
    t(
      'Trae lo que ya habías visto. En Jellyfin: Panel, Claves de API, crea una. Voyen la usa una vez y no la guarda.',
      'Brings what you had already watched. In Jellyfin: Dashboard, API Keys, create one. Voyen uses it once and does not store it.',
    ),
  ],
  goodreads: () => [
    'Goodreads',
    '.csv',
    t(
      'En Goodreads: My Books, Import and export, Export Library.',
      'On Goodreads: My Books, Import and export, Export Library.',
    ),
  ],
  myanimelist: () => [
    'MyAnimeList',
    '.xml',
    t(
      'En MyAnimeList: Profile, Export. Descomprime el .gz antes de subirlo.',
      'On MyAnimeList: Profile, Export. Unzip the .gz before uploading.',
    ),
  ],
}
type Prev = {
  total: number
  works: number
  duplicates: number
  skipped: number
  byKind: Record<string, number>
  from: string | null
  to: string | null
  dateOrder: 'dmy' | 'mdy' | null
  ambiguous: boolean
  sample: { kind: string; title: string; season?: number; number?: number; label?: string; day: string | null }[]
}
export function ImportSection() {
  const me = useMe(),
    [format, setFormat] = useState('netflix'),
    [text, setText] = useState(''),
    [prev, setPrev] = useState<Prev | null>(null),
    [busy, act] = useAct(),
    [, accept, help] = HELP[format](),
    // Leer otro servidor de la red es cosa de quien administra.
    formats = Object.keys(HELP).filter(k => k !== 'jellyfin' || me?.role === 'admin')
  const job = useQuery<{
      job: { running: boolean; done: number; total: number; matched: number } | null
      unlinked: number
    }>({
      queryKey: ['link-job'],
      queryFn: () => api('/link-job'),
      refetchInterval: q => (q.state.data?.job?.running ? 2000 : false),
    }),
    j = job.data?.job
  const look = (tx: string, dateOrder?: string) =>
    act(async () => {
      setPrev(null)
      setPrev(await api('/import/preview', 'POST', { format, text: tx, dateOrder }))
    })
  const reset = () => {
    setText('')
    setPrev(null)
  }
  return (
    <section id="importar">
      <h2>{t('Importar historial', 'Import history')}</h2>
      <div className="chips" role="group" aria-label={t('Origen', 'Source')}>
        {formats.map(k => (
          <button
            key={k}
            className="chip"
            aria-pressed={format === k}
            onClick={() => {
              setFormat(k)
              reset()
            }}
          >
            {HELP[k]()[0]}
          </button>
        ))}
      </div>
      <p className="soft">{help}</p>
      {format === 'jellyfin' ? (
        <form
          className="stack"
          onSubmit={e => {
            e.preventDefault()
            const v = Object.fromEntries(new FormData(e.currentTarget))
            act(async () => {
              setPrev(null)
              const { text: tx } = await api<{ text: string }>('/import/jellyfin', 'POST', v)
              setText(tx)
              setPrev(await api('/import/preview', 'POST', { format, text: tx }))
            })
          }}
        >
          <Field label={t('Dirección de Jellyfin', 'Jellyfin address')}>
            <input className="input" name="server" type="url" required placeholder="http://192.168.1.10:8096" />
          </Field>
          <Field label={t('Usuario de Jellyfin', 'Jellyfin user')}>
            <input className="input" name="user" required autoComplete="off" />
          </Field>
          <PasswordField label={t('Clave de API', 'API key')} name="key" required autoComplete="off" />
          <div className="actions">
            <button className="btn" disabled={busy}>
              {t('Leer historial', 'Read history')}
            </button>
          </div>
        </form>
      ) : (
        <Field label={t('Archivo', 'File')}>
          <input
            key={format + (text ? '' : '0')}
            className="input"
            type="file"
            accept={accept}
            onChange={async e => {
              const f = e.target.files?.[0]
              if (f) {
                const x = await f.text()
                setText(x)
                look(x)
              }
            }}
          />
        </Field>
      )}
      {busy && (
        <p role="status" className="muted">
          {t('Leyendo', 'Reading')}
        </p>
      )}
      {prev && (
        <div className="panel">
          <h3 className="num">
            {t(
              `${nf(prev.total)} registros de ${nf(prev.works)} obras`,
              `${nf(prev.total)} entries from ${nf(prev.works)} titles`,
            )}
          </h3>
          <p className="soft small num">
            {[
              Object.entries(prev.byKind)
                .map(([k, n]) => `${kindPlural(k)}: ${nf(n)}`)
                .join(', '),
              prev.from && `${dateOf(prev.from)} - ${dateOf(prev.to!)}`,
              prev.duplicates > 0 && t(`${nf(prev.duplicates)} ya estaban`, `${nf(prev.duplicates)} already here`),
              prev.skipped > 0 &&
                t(
                  `${nf(prev.skipped)} no se pueden leer (anuncios, borrados o sin fecha)`,
                  `${nf(prev.skipped)} cannot be read (ads, removed or undated)`,
                ),
            ]
              .filter(Boolean)
              .join('. ')}
          </p>
          {prev.dateOrder && (
            <div className="stack" style={{ gap: 6 }}>
              <p className={prev.ambiguous ? '' : 'muted small'}>
                {prev.ambiguous
                  ? t(
                      'No es claro el orden de las fechas. Revisa los ejemplos y elige:',
                      'The date order is unclear. Check the samples and choose:',
                    )
                  : t('Orden de fechas', 'Date order')}
              </p>
              <div className="chips">
                {(['dmy', 'mdy'] as const).map(o => (
                  <button key={o} className="chip" aria-pressed={prev.dateOrder === o} onClick={() => look(text, o)}>
                    {o === 'dmy' ? t('Día/mes/año', 'Day/month/year') : t('Mes/día/año', 'Month/day/year')}
                  </button>
                ))}
              </div>
            </div>
          )}
          <table>
            <tbody>
              {prev.sample.map((s, i) => (
                <tr key={i}>
                  <td>
                    {s.title}
                    <div className="muted small">{[posLabel(s.kind, s), s.label].filter(Boolean).join(', ')}</div>
                  </td>
                  <td className="r small soft">
                    {s.day
                      ? dateOf(s.day, { day: 'numeric', month: 'short', year: 'numeric' })
                      : t('sin fecha', 'no date')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions">
            <button className="btn" onClick={reset}>
              {t('Cancelar', 'Cancel')}
            </button>
            <button
              className="btn main-action"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const r = await api('/import/run', 'POST', { format, text, dateOrder: prev.dateOrder ?? undefined })
                  reset()
                  refresh()
                  toast(t(`Se importaron ${nf(r.events)} registros`, `${nf(r.events)} entries imported`))
                })
              }
            >
              {t('Importar', 'Import')}
            </button>
          </div>
        </div>
      )}
      {(j?.running || !!job.data?.unlinked) && (
        <div className="panel">
          <h3>
            {t(
              `${nf(job.data!.unlinked)} fichas sin portada ni episodios`,
              `${nf(job.data!.unlinked)} titles without cover or episodes`,
            )}
          </h3>
          <p className="soft small">
            {t(
              'Voyen puede buscarlas y enlazar solo las que coincidan exactamente. Las demás quedan igual.',
              'Voyen can look them up and link only exact matches. The rest stay as they are.',
            )}
          </p>
          {j?.running ? (
            <p role="status" className="num">
              {t(
                `${nf(j.done)} de ${nf(j.total)}, ${nf(j.matched)} enlazadas`,
                `${nf(j.done)} of ${nf(j.total)}, ${nf(j.matched)} linked`,
              )}
            </p>
          ) : (
            <div className="row">
              <button
                className="btn"
                onClick={() =>
                  act(async () => {
                    await api('/link-job', 'POST', {})
                    await job.refetch()
                  })
                }
              >
                {t('Completar fichas', 'Complete titles')}
              </button>
              {j && (
                <span className="muted small">
                  {t(`${nf(j.matched)} enlazadas la última vez`, `${nf(j.matched)} linked last time`)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

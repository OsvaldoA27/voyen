import { kindPlural } from '../../lib/kinds.ts'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { LinkQueueDialog } from './LinkQueueDialog.tsx'
import { RepairSeries } from './RepairSeries.tsx'
import { SeriesPicker } from './SeriesPicker.tsx'
import type { Group } from '../../../server/transfer/series.ts'
import { SheetColumns } from './SheetColumns.tsx'
import type { ColumnMap, SheetInfo } from '../../../server/transfer/sheet.ts'
import { Field, PasswordField } from '../ui/fields.tsx'
import { api, qc, refresh } from '../../lib/api.ts'
import { dateOf, hours, nf } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { posLabel } from '../../lib/progress.ts'
import { useMe, useHosted } from '../../lib/session.ts'
import { readFiles } from '../../lib/unzip.ts'
import { toast } from '../../lib/toast.ts'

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
    '.json,.zip',
    t(
      'En takeout.google.com elige solo YouTube, historial, y cambia el formato de HTML a JSON. Lo de YouTube Music va a tu música.',
      'On takeout.google.com choose only YouTube, history, and change the format from HTML to JSON. YouTube Music plays go to your music.',
    ),
  ],
  letterboxd: () => [
    'Letterboxd',
    '.csv,.zip',
    t(
      'En Letterboxd: Settings, Data, Export. Sube el .zip para tu diario, y luego watched.csv para lo que no tiene fecha.',
      'On Letterboxd: Settings, Data, Export. Upload the .zip for your diary, then watched.csv for undated ones.',
    ),
  ],
  trakt: () => [
    'Trakt',
    '.json,.zip',
    t(
      'En Trakt: Settings, Data, Export. Sube el .zip tal cual: trae historial, calificaciones y pendientes.',
      'On Trakt: Settings, Data, Export. Upload the .zip as is: it has history, ratings and watchlist.',
    ),
  ],
  tvtime: () => [
    'TV Time',
    '.json,.csv,.zip',
    t(
      'TV Time cerró en julio de 2026. Si alcanzaste a descargar tus datos, sube el .zip tal cual: sirven los de la app y los de datos personales.',
      'TV Time shut down in July 2026. If you downloaded your data in time, upload the .zip as is: both the app export and the personal data one work.',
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
  spotify: () => [
    'Spotify',
    '.json,.zip',
    t(
      'En spotify.com, Cuenta, Privacidad, pide "Historial de reproducción ampliado". Llega por correo en unos días. Sube el .zip tal cual.',
      'On spotify.com, Account, Privacy, request "Extended streaming history". It arrives by email in a few days. Upload the .zip as is.',
    ),
  ],
  listenbrainz: () => [
    'ListenBrainz',
    '.jsonl,.zip',
    t(
      'En listenbrainz.org: Settings, Export data. Sube el .zip tal cual.',
      'On listenbrainz.org: Settings, Export data. Upload the .zip as is.',
    ),
  ],
  csv: () => [
    t('Otra hoja (CSV)', 'Any sheet (CSV)'),
    '.csv,.tsv,.txt',
    t(
      'IMDb, StoryGraph, Simkl o tu propia hoja de Excel o Google guardada como CSV. Voyen reconoce las columnas y puedes corregirlas antes de importar.',
      'IMDb, StoryGraph, Simkl or your own Excel or Google sheet saved as CSV. Voyen recognizes the columns and you can fix them before importing.',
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
    '.xml,.gz',
    t(
      'En MyAnimeList: Profile, Export. Sube el .gz tal cual.',
      'On MyAnimeList: Profile, Export. Upload the .gz as is.',
    ),
  ],
}
/** Qué archivos interesan dentro de un .zip. */
const INSIDE: Record<string, RegExp> = {
  spotify: /streaming_?history[^/]*\.json$/i,
  listenbrainz: /listens\/.*\.jsonl$/i,
  youtube: /(watch-history|historial de reproducciones)\.json$/i,
  // También trae `deleted/diary.csv`, con lo que borraste.
  letterboxd: /^(?!(.*\/)?(deleted|orphaned)\/)(.*\/)?diary\.csv$/i,
  // De unas cincuenta hojas, las que dicen qué viste y cómo lo calificaste.
  tvtime: /(tracking-prod-records(-v2)?|tv_show_rate|tvtime-(movies|series|series-episodes))\.(csv|json)$/i,
  trakt: /(history|ratings|watchlist)[^/]*\.json$/i,
}
type Prev = {
  music: { listens: number; artists: number; minutes: number; from: string; to: string } | null
  total: number
  works: number
  duplicates: number
  skipped: number
  byKind: Record<string, number>
  from: string | null
  to: string | null
  dateOrder: 'dmy' | 'mdy' | null
  ambiguous: boolean
  sheet: SheetInfo | null
  series: Group[]
  sample: { kind: string; title: string; season?: number; number?: number; label?: string; day: string | null }[]
}
export function ImportSection() {
  const me = useMe(),
    [format, setFormat] = useState('netflix'),
    [text, setText] = useState(''),
    [prev, setPrev] = useState<Prev | null>(null),
    [busy, act] = useAct(),
    [pick, setPick] = useState(false),
    [, accept, help] = HELP[format](),
    // Leer otro servidor de la red es cosa de quien administra.
    hosted = useHosted(),
    formats = Object.keys(HELP).filter(k => k !== 'jellyfin' || (me?.role === 'admin' && !hosted))
  const job = useQuery<{
      job: { running: boolean; done: number; total: number; matched: number } | null
      unlinked: number
    }>({
      queryKey: ['link-job'],
      queryFn: () => api('/link-job'),
      refetchInterval: q => (q.state.data?.job?.running ? 2000 : false),
    }),
    j = job.data?.job
  type Options = { dateOrder?: string; map?: ColumnMap; kind?: string; series?: string[] }
  const [opts, setOpts] = useState<Options>({})
  const look = async (tx: string, o: Options = {}) => {
    const p = await api<Prev>('/import/preview', 'POST', { format, text: tx, ...o })
    setOpts(o)
    setPrev(p)
  }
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
            multiple={['.json', '.jsonl'].some(x => accept.startsWith(x))}
            onChange={e => {
              const f = [...(e.target.files ?? [])]
              if (f.length)
                act(async () => {
                  const x = await readFiles(f, INSIDE[format] ?? /./)
                  if (!x) throw new Error(t('Ese .zip no trae el historial', 'That .zip does not contain the history'))
                  setPrev(null)
                  setText(x)
                  await look(x)
                })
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
          {prev.music && (
            <>
              <h3 className="num">
                {t(
                  `${nf(prev.music.listens)} canciones escuchadas de ${nf(prev.music.artists)} artistas`,
                  `${nf(prev.music.listens)} plays from ${nf(prev.music.artists)} artists`,
                )}
              </h3>
              <p className="soft small num">
                {hours(prev.music.minutes)}, {dateOf(prev.music.from)} - {dateOf(prev.music.to)}
              </p>
            </>
          )}
          {prev.total > 0 && (
            <h3 className="num">
              {t(
                `${nf(prev.total)} registros de ${nf(prev.works)} obras`,
                `${nf(prev.total)} entries from ${nf(prev.works)} titles`,
              )}
            </h3>
          )}
          <p className="soft small num">
            {[
              Object.entries(prev.byKind)
                .map(([k, n]) => `${kindPlural(k)}: ${nf(n)}`)
                .join(', '),
              prev.from && `${dateOf(prev.from)} - ${dateOf(prev.to!)}`,
              prev.duplicates > 0 && t(`${nf(prev.duplicates)} ya estaban`, `${nf(prev.duplicates)} already here`),
              prev.skipped > 0 &&
                t(
                  `${nf(prev.skipped)} no se pueden leer (anuncios, saltados, borrados o sin fecha)`,
                  `${nf(prev.skipped)} cannot be read (ads, skipped, removed or undated)`,
                ),
            ]
              .filter(Boolean)
              .join('. ')}
          </p>
          {prev.sheet && (
            <SheetColumns s={prev.sheet} busy={busy} change={o => act(() => look(text, { ...opts, ...o }))} />
          )}
          {!!prev.series.length && (
            <SeriesPicker
              groups={prev.series}
              busy={busy}
              change={series => act(() => look(text, { ...opts, series }))}
            />
          )}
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
                  <button
                    key={o}
                    className="chip"
                    aria-pressed={prev.dateOrder === o}
                    onClick={() => act(() => look(text, { ...opts, dateOrder: o }))}
                  >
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
                  const r = await api('/import/run', 'POST', {
                    format,
                    text,
                    ...opts,
                    dateOrder: prev.dateOrder ?? undefined,
                  })
                  reset()
                  refresh()
                  if (r.listens) qc.invalidateQueries({ queryKey: ['me'] })
                  const n = nf(r.events + r.listens)
                  toast(t(`Se importaron ${n} registros`, `${n} entries imported`))
                })
              }
            >
              {t('Importar', 'Import')}
            </button>
          </div>
        </div>
      )}
      <RepairSeries />
      {pick && (
        <LinkQueueDialog
          close={() => {
            setPick(false)
            job.refetch()
          }}
        />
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
          <div className="row">
            {j?.running ? (
              <p role="status" className="num">
                {t(
                  `${nf(j.done)} de ${nf(j.total)}, ${nf(j.matched)} enlazadas`,
                  `${nf(j.done)} of ${nf(j.total)}, ${nf(j.matched)} linked`,
                )}
              </p>
            ) : (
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
            )}
            <button className="btn" onClick={() => setPick(true)}>
              {t('Elegir a mano', 'Choose by hand')}
            </button>
            {j && !j.running && (
              <span className="muted small">
                {t(`${nf(j.matched)} enlazadas la última vez`, `${nf(j.matched)} linked last time`)}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

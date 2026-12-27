import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { misread } from '../../../server/transfer/repair.ts'
import { api, qc, refresh } from '../../lib/api.ts'
import { nf } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'
import { SeriesPicker } from './SeriesPicker.tsx'

/** Episodios que una versión anterior guardó como películas al leer el historial de Netflix. */
export function RepairSeries() {
  const q = useQuery<ReturnType<typeof misread>>({ queryKey: ['misread'], queryFn: () => api('/repair/series') }),
    [on, setOn] = useState<string[] | null>(null),
    [busy, act] = useAct()
  if (!q.data?.series.length) return null
  const groups = q.data.series.map(g => ({ ...g, on: on ? on.includes(g.title) : g.on })),
    picked = groups.filter(g => g.on),
    n = picked.reduce((s, g) => s + g.count, 0)
  return (
    <div className="panel" id="revisar">
      <h3>{t('Películas que parecen episodios', 'Movies that look like episodes')}</h3>
      <p className="soft small">
        {t(
          'Netflix no dice si algo era película o serie. Marca las que sí son series: sus episodios se juntan en una sola ficha, con su fecha, calificación y notas. Antes se guarda un respaldo.',
          'Netflix does not say whether something was a movie or a show. Tick the ones that are shows: their episodes are gathered in one title, keeping date, rating and notes. A backup is saved first.',
        )}
      </p>
      <SeriesPicker groups={groups} busy={busy} change={setOn} />
      <div className="actions">
        <button
          className="btn main-action"
          disabled={busy || !n}
          onClick={() =>
            act(async () => {
              const r = await api<{ episodes: number; series: number }>('/repair/series', 'POST', {
                series: picked.map(g => g.title),
              })
              setOn(null)
              refresh()
              await Promise.all(['misread', 'link-job'].map(k => qc.invalidateQueries({ queryKey: [k] })))
              toast(
                t(
                  `${nf(r.episodes)} episodios en ${r.series === 1 ? 'una serie' : `${nf(r.series)} series`}`,
                  `${nf(r.episodes)} episodes in ${r.series === 1 ? 'one show' : `${nf(r.series)} shows`}`,
                ),
              )
            })
          }
        >
          {n === 1 ? t('Convertir 1', 'Convert 1') : t(`Convertir ${nf(n)}`, `Convert ${nf(n)}`)}
        </button>
      </div>
    </div>
  )
}

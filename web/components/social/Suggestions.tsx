import { useQuery } from '@tanstack/react-query'
import type { suggestions } from '../../../server/social/together.ts'
import { Cover } from '../work/Cover.tsx'
import { api, refresh } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { kindName, kindWords } from '../../lib/kinds.ts'

/** Lo que te recomiendan en casa. Nada entra a tu biblioteca sin que lo digas. */
export function Suggestions() {
  const q = useQuery<ReturnType<typeof suggestions>>({ queryKey: ['suggestions'], queryFn: () => api('/suggestions') }),
    [busy, act] = useAct()
  if (!q.data?.length) return null
  const answer = (id: number, action: string) =>
    act(async () => {
      await api(`/suggestions/${id}`, 'POST', { action })
      refresh()
    })
  return (
    <section className="section" id="recomendaciones">
      <h2>{t('Te recomiendan', 'Recommended to you')}</h2>
      <ul className="stack">
        {q.data.map(s => (
          <li key={s.id} className="panel suggestion">
            <Cover src={s.workId ? `/api/covers/${s.workId}` : s.coverUrl} kind={s.kind} />
            <div className="stack" style={{ gap: 12, alignContent: 'start' }}>
              <div>
                <h3>{s.title}</h3>
                <p className="soft small">
                  {[kindName(s.kind), s.year].filter(Boolean).join(', ')}. {t('De', 'From')} {s.from}
                </p>
              </div>
              {s.note && <p>{s.note}</p>}
              {s.workId && <p className="muted small">{t('Ya está en tu biblioteca', 'Already in your library')}</p>}
              <div className="row wrap">
                <button className="btn main-action" disabled={busy} onClick={() => answer(s.id, 'planned')}>
                  {t('Pendiente', 'Later')}
                </button>
                <button className="btn" disabled={busy} onClick={() => answer(s.id, 'done')}>
                  {kindWords(s.kind)[2] ? t('Ya la terminé', 'Already finished') : kindWords(s.kind)[4]}
                </button>
                <button className="btn quiet" disabled={busy} onClick={() => answer(s.id, 'no')}>
                  {t('No, gracias', 'No, thanks')}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

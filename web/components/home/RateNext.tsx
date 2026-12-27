import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import type { Card } from '../../../server/library/card.ts'
import { api, qc, refresh } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { toast } from '../../lib/toast.ts'
import { Stars } from '../ui/Stars.tsx'
import { Cover } from '../work/Cover.tsx'

type Next = { total: number; next: Card | null }
/** Lo que se saltó en este navegador, para no preguntar dos veces por lo mismo. */
const skipped = () => (localStorage.unrated ?? '').split(',').filter(Boolean) as string[]

/** Califica de corrido lo que terminaste, de lo más reciente a lo más viejo. */
export function RateNext() {
  const [skip, setSkip] = useState(skipped),
    [value, setValue] = useState<number | null>(null),
    [busy, act] = useAct()
  const q = useQuery<Next>({
      queryKey: ['unrated', skip.join()],
      queryFn: () => api(`/unrated?skip=${skip.join()}`),
      placeholderData: p => p,
    }),
    c = q.data?.next
  if (!c) return null
  const rate = (id: number, rating: number | null) => api(`/works/${id}`, 'PATCH', { rating })
  const next = async () => {
    setValue(null)
    await qc.invalidateQueries({ queryKey: ['unrated'] })
  }
  return (
    <section className="section">
      <div>
        <h2>{t('¿Qué te pareció?', 'What did you think?')}</h2>
        <p className="soft small num">
          {q.data!.total === 1
            ? t('Terminada y sin calificar', 'Finished and not rated')
            : t(`${nf(q.data!.total)} terminadas sin calificar`, `${nf(q.data!.total)} finished and not rated`)}
        </p>
      </div>
      <form
        key={c.id}
        className="rate"
        onSubmit={e => {
          e.preventDefault()
          if (value)
            act(async () => {
              await rate(c.id, value)
              refresh()
              await next()
              toast(t(`Calificaste ${c.title}`, `You rated ${c.title}`), async () => {
                await rate(c.id, null)
                refresh()
              })
            })
        }}
      >
        <Link href={`/obra/${c.id}`} tabIndex={-1} aria-hidden>
          <Cover src={c.cover} kind={c.kind} size="sm" />
        </Link>
        <div className="grow">
          <Link href={`/obra/${c.id}`}>
            <h3 className="clip">{c.title}</h3>
          </Link>
          <p className="muted small num">{[kindName(c.kind), c.year].filter(Boolean).join(', ')}</p>
        </div>
        <Stars now value={value} onChange={setValue} />
        <div className="row">
          <button className="btn" disabled={busy || !value}>
            {t('Guardar', 'Save')}
          </button>
          <button
            type="button"
            className="btn quiet"
            disabled={busy}
            onClick={() => {
              const s = [...skip, String(c.id)].slice(-400)
              localStorage.unrated = s.join()
              setValue(null)
              setSkip(s)
            }}
          >
            {t('Saltar', 'Skip')}
          </button>
        </div>
      </form>
    </section>
  )
}

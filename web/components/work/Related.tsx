import { Link } from 'wouter'
import type { WorkDetail } from '../../../server/library/library.ts'
import type { Relation } from '../../../server/library/groups.ts'
import { Cover } from './Cover.tsx'
import { api, refresh } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { statusName, whereAmI } from '../../lib/progress.ts'
import { toast } from '../../lib/toast.ts'

const ROLE = (r: Relation['role']) =>
  ({
    before: t('Va antes', 'Comes before'),
    after: t('Sigue después', 'Comes after'),
    adaptation: t('Misma historia, otro medio', 'Same story, other medium'),
    related: t('Relacionada', 'Related'),
  })[r]

/** Otras temporadas, precuelas y versiones que la fuente trata como fichas aparte. */
export function Related({ w }: { w: WorkDetail }) {
  const [busy, act] = useAct(),
    { owned, missing } = w.related
  if (!owned.length && !missing.length) return null
  return (
    <section className="section">
      <h2>{w.saga ?? t('La misma historia', 'The same story')}</h2>
      <ul className="related">
        {owned.map(c => (
          <li key={c.id}>
            <Link href={`/obra/${c.id}`} tabIndex={-1} aria-hidden>
              <Cover src={c.cover} kind={c.kind} size="sm" />
            </Link>
            <div className="grow">
              <p className="muted small">{ROLE(c.role)}</p>
              <Link href={`/obra/${c.id}`}>
                <h3>{c.title}</h3>
              </Link>
              <p className="soft small num">
                {[kindName(c.kind), c.year, c.status === 'active' ? whereAmI(c) : statusName(c.status)]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
          </li>
        ))}
        {missing.map(r => (
          <li key={`${r.provider}:${r.externalId}`}>
            <div className="grow">
              <p className="muted small">{ROLE(r.role)}</p>
              <h3>{r.title}</h3>
              <p className="soft small num">{[kindName(r.kind), r.year].filter(Boolean).join(', ')}</p>
            </div>
            {r.provider === 'kitsu-manga' ? (
              // Se conoce por otra fuente: hay que buscarla en la de manga.
              <Link
                className="btn small"
                href={`/buscar?${new URLSearchParams({ q: r.title, kind: r.kind })}`}
                aria-label={t(`Buscar ${r.title}, ${kindName(r.kind)}`, `Find ${r.title}, ${kindName(r.kind)}`)}
              >
                {t('Buscar', 'Find')}
              </Link>
            ) : (
              <button
                className="btn small"
                disabled={busy}
                aria-label={t(`Agregar ${r.title}`, `Add ${r.title}`)}
                onClick={() =>
                  act(async () => {
                    await api('/works', 'POST', {
                      provider: r.provider,
                      externalId: r.externalId,
                      kind: r.kind,
                      title: r.title,
                      year: r.year,
                    })
                    refresh()
                    toast(t(`${r.title} está en tus pendientes`, `${r.title} is on your list`))
                  })
                }
              >
                {t('Agregar', 'Add')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

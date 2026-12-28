import type { Shared } from '../../../server/social/shares.ts'
import { hours, nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

/** Las cuatro cifras de un año. */
export const YearFigures = ({ y }: { y: NonNullable<Shared['year']> }) => (
  <dl className="figures">
    {(
      [
        [t('Tiempo', 'Time'), hours(y.minutes)],
        [t('Obras terminadas', 'Titles finished'), nf(y.finished)],
        [t('Días activos', 'Active days'), nf(y.activeDays)],
        [t('Mejor racha', 'Best streak'), t(`${y.streak} días`, `${y.streak} days`)],
      ] as const
    ).map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
)

import type { Group } from '../../../server/transfer/series.ts'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

/** Qué nombres son series. Se marcan solos los que se vieron seguidos; la persona corrige. */
export function SeriesPicker({
  groups,
  busy,
  change,
}: {
  groups: Group[]
  busy: boolean
  change: (on: string[]) => void
}) {
  return (
    <fieldset className="picks" disabled={busy}>
      <legend>{t('Estos nombres son series', 'These names are shows')}</legend>
      <ul>
        {groups.map(g => (
          <li key={g.title}>
            <label className="tick">
              <input
                type="checkbox"
                checked={g.on}
                onChange={e => change(groups.filter(x => (x === g ? e.target.checked : x.on)).map(x => x.title))}
              />
              <span className="grow">{g.title}</span>
              <span className="muted small num">
                {g.count === 1
                  ? t('1 episodio', '1 episode')
                  : t(`${nf(g.count)} episodios`, `${nf(g.count)} episodes`)}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}

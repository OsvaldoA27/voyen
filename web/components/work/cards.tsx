import { Link } from 'wouter'
import type { Card } from '../../../server/library/library.ts'
import { Advance, Open } from './Advance.tsx'
import { Cover } from './Cover.tsx'
import { Ribbon } from './Ribbon.tsx'
import { kindName } from '../../lib/kinds.ts'
import { nf } from '../../lib/format.ts'
import { useEpisodeTitle } from '../../lib/spoilers.ts'
import { t } from '../../lib/i18n.ts'
import { posLabel, whereAmI } from '../../lib/progress.ts'

export function Row({ c }: { c: Card }) {
  return (
    <li className="item">
      <Link href={`/obra/${c.id}`} tabIndex={-1} aria-hidden>
        <Cover src={c.cover} kind={c.kind} size="sm" />
      </Link>
      <div className="grow">
        <Link href={`/obra/${c.id}`} className="clip" style={{ display: 'block' }}>
          {c.title}
        </Link>
        <p className="soft small num">{whereAmI(c)}</p>
      </div>
      <div className="slot">
        <Ribbon c={c} />
      </div>
      {c.open ? <Open c={c} compact /> : <span className="slot gap" />}
      <Advance c={c} compact />
    </li>
  )
}
/** Lo que sigue, no la obra: imagen ancha, qué parte toca, cuánto falta y el botón para avanzar. */
export function Continue({ c }: { c: Card }) {
  const name = useEpisodeTitle()
  const p = c.progress,
    left = p.total && p.mode !== 'time' ? p.total - p.seen : 0
  return (
    <li className="continue">
      <Link href={`/obra/${c.id}`} className="still">
        <div className={`frame ${c.backdrop ? '' : 'tall'}`}>
          <Cover src={c.backdrop ?? c.cover} kind={c.kind} />
          <Ribbon c={c} />
        </div>
        <div className="row between muted small num">
          <span className="clip">
            {p.next?.number != null ? c.title : [kindName(c.kind), c.year].filter(Boolean).join(', ')}
          </span>
          {left > 0 && (
            <span className="left">{t(left === 1 ? 'Queda 1' : `Quedan ${nf(left)}`, `${nf(left)} left`)}</span>
          )}
        </div>
        <b className="clip">
          {p.next?.number != null ? [posLabel(c.kind, p.next), name(p.next.title)].filter(Boolean).join(': ') : c.title}
        </b>
      </Link>
      <div className="row">
        <Advance c={c} compact />
        <Open c={c} compact />
      </div>
    </li>
  )
}
/** Con `pick`, tocarla la selecciona en lugar de abrirla. */
export function Tile({
  c,
  pick,
  note,
}: {
  c: Card
  pick?: { on: boolean; toggle: () => void }
  /** Lo que se lee bajo el título, en lugar del avance. */
  note?: string
}) {
  const face = (
    <>
      <Cover src={c.cover} kind={c.kind} />
      <Ribbon c={c} />
      <div>
        <b>{c.title}</b>
        <span className="muted small num">
          {note ??
            (c.progress.seen && c.progress.mode !== 'once'
              ? whereAmI(c)
              : [kindName(c.kind), c.year].filter(Boolean).join(', '))}
        </span>
      </div>
    </>
  )
  return pick ? (
    <label className="tile selectable">
      <input type="checkbox" checked={pick.on} onChange={pick.toggle} />
      {face}
    </label>
  ) : (
    <Link href={`/obra/${c.id}`} className="tile">
      {face}
    </Link>
  )
}

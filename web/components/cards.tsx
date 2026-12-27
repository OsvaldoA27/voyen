import { Link } from 'wouter'
import type { Card } from '../../server/library.ts'
import { Advance, Open } from './Advance.tsx'
import { Cover } from './Cover.tsx'
import { Ribbon } from './Ribbon.tsx'
import { kindName } from '../lib/kinds.ts'
import { whereAmI } from '../lib/progress.ts'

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
/** Portada en curso: a dónde ir, en qué vas y el botón para avanzar. */
export const Continue = ({ c }: { c: Card }) => (
  <li className="continue">
    <Tile c={c} />
    <div className="row">
      <Advance c={c} compact />
      <Open c={c} compact />
    </div>
  </li>
)
export function Tile({ c }: { c: Card }) {
  return (
    <Link href={`/obra/${c.id}`} className="tile">
      <Cover src={c.cover} kind={c.kind} />
      <Ribbon c={c} />
      <div>
        <b>{c.title}</b>
        <span className="muted small num">
          {c.progress.seen && c.progress.mode !== 'once'
            ? whereAmI(c)
            : [kindName(c.kind), c.year].filter(Boolean).join(', ')}
        </span>
      </div>
    </Link>
  )
}

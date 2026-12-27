import { Link } from 'wouter'
import { ArrowSquareOut } from '@phosphor-icons/react'
import type { Card } from '../../server/library.ts'
import { Advance, Resume } from './Advance.tsx'
import { Cover } from './Cover.tsx'
import { Ribbon } from './Ribbon.tsx'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { posLabel, whereAmI } from '../lib/progress.ts'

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
      {c.resumeUrl ? (
        <a
          className="btn quiet icon"
          href={c.resumeUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={t(`Seguir ${c.title}`, `Resume ${c.title}`)}
        >
          <ArrowSquareOut size={18} />
        </a>
      ) : (
        <span className="slot gap" />
      )}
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
      {c.resumeUrl && (
        <a
          className="btn quiet icon"
          href={c.resumeUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={t(`Seguir ${c.title}`, `Resume ${c.title}`)}
        >
          <ArrowSquareOut size={18} />
        </a>
      )}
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
export { posLabel }

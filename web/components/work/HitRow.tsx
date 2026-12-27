import { Cover } from './Cover.tsx'
import { type Hit } from '../../lib/hooks.ts'
import { kindName } from '../../lib/kinds.ts'

export const HitRow = ({ h, children }: { h: Hit; children: React.ReactNode }) => (
  <li className="item">
    <Cover src={h.coverUrl} kind={h.kind} size="sm" />
    <div className="grow">
      <h3 className="clip">{h.title}</h3>
      <p className="soft small clip">{[kindName(h.kind), h.year].filter(Boolean).join(', ')}</p>
      {h.subtitle && h.subtitle !== h.title && <p className="muted small clip">{h.subtitle}</p>}
    </div>
    {children}
  </li>
)

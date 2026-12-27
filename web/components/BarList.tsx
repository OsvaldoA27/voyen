import { Link } from 'wouter'

export const BarList = ({
  rows,
  lead,
}: {
  rows: { key: string; name: string; value: number; text: string; sub?: string; href?: string }[]
  lead?: boolean
}) => {
  const max = Math.max(...rows.map(r => r.value), 1)
  return (
    <ul className="bars">
      {rows.map(r => (
        <li key={r.key}>
          <div className="row between">
            <span>
              {r.href ? <Link href={r.href}>{r.name}</Link> : r.name}
              {r.sub && <span className="muted small"> {r.sub}</span>}
            </span>
            <span className="num soft">{r.text}</span>
          </div>
          <div className={`bar ${lead ? 'lead-bar' : ''}`} style={{ width: `${(r.value / max) * 100}%` }} />
        </li>
      ))}
    </ul>
  )
}

import { useEffect, useRef, useState } from 'react'
import { dateOf, hours, today } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

const HEAT = ['var(--raised)', 'var(--h1)', 'var(--h2)', 'var(--h3)', 'var(--h4)']
// Cortes fijos: menos de 30 min, 1 h, 2 h y más. Un día se compara igual con cualquier año.
const level = (m: number) => (m <= 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 120 ? 3 : 4)

type HeatData = { year: number | null; days: Record<string, unknown>[] }
/** Minutos por día de un año. Se recorre con puntero o con flechas. */
export function Heatmap({ s }: { s: HeatData }) {
  const box = useRef<HTMLDivElement>(null),
    [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null),
    [cur, setCur] = useState<number | null>(null)
  const end = s.year ? `${s.year}-12-31` : today(),
    start = s.year ? `${s.year}-01-01` : new Date(Date.parse(end) - 364 * 864e5).toISOString().slice(0, 10)
  const by = new Map(s.days.map(d => [d.day as string, d.minutes as number])),
    t0 = Date.parse(start),
    lead = (new Date(t0).getUTCDay() + 6) % 7
  const cells = Array.from({ length: Math.round((Date.parse(end) - t0) / 864e5) + 1 }, (_, i) => {
    const day = new Date(t0 + i * 864e5).toISOString().slice(0, 10)
    return { day, m: by.get(day) ?? 0, x: Math.floor((i + lead) / 7) * 17 + 28, y: ((i + lead) % 7) * 17 + 20 }
  })
  useEffect(() => {
    box.current!.scrollLeft = s.year && String(s.year) !== today().slice(0, 4) ? 0 : box.current!.scrollWidth
  }, [s.year])
  const label = (c: (typeof cells)[number]) =>
    `${dateOf(c.day, { day: 'numeric', month: 'short', year: 'numeric' })}: ${c.m ? hours(c.m) : t('nada', 'nothing')}`
  const show = (i: number | null) => {
    setCur(i)
    if (i == null) return setTip(null)
    const r = box.current!.querySelectorAll('rect')[i].getBoundingClientRect()
    setTip({ x: Math.min(innerWidth - 90, Math.max(90, r.x + 7)), y: r.y, text: label(cells[i]) })
  }
  const W = cells.at(-1)!.x + 16
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div
        className="heat"
        ref={box}
        tabIndex={0}
        role="group"
        aria-label={t('Tiempo por día. Usa las flechas para recorrer', 'Time per day. Use arrow keys to move')}
        onBlur={() => show(null)}
        onScroll={() => setTip(null)}
        onKeyDown={e => {
          const k = ({ ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key]
          if (k) {
            e.preventDefault()
            show(Math.min(cells.length - 1, Math.max(0, (cur ?? cells.length - 1 - k) + k)))
          }
        }}
      >
        <svg width={W} height={140} viewBox={`0 0 ${W} 140`} onPointerLeave={() => show(null)} aria-hidden>
          {cells.map((c, i) => (
            <rect
              key={c.day}
              className={i === cur ? 'cur' : ''}
              x={c.x}
              y={c.y}
              width={15}
              height={15}
              fill={HEAT[level(c.m)]}
              onPointerEnter={() => show(i)}
            />
          ))}
          {cells
            .filter((c, i) => c.day.endsWith('-01') && i + 20 < cells.length)
            .map(c => (
              <text key={c.day} x={c.x} y={12}>
                {dateOf(c.day, { month: 'short' })}
              </text>
            ))}
          {[0, 2, 4].map(d => (
            <text key={d} x={0} y={d * 17 + 32}>
              {[t('Lun', 'Mon'), '', t('Mié', 'Wed'), '', t('Vie', 'Fri')][d]}
            </text>
          ))}
        </svg>
      </div>
      <div className="scale">
        {HEAT.map((c, i) => (
          <span key={c} className="row" style={{ gap: 4, marginRight: 8 }}>
            <i style={{ background: c }} />
            {[t('nada', 'none'), '< 30 min', '< 1 h', '< 2 h', '2 h +'][i]}
          </span>
        ))}
      </div>
      {tip && (
        <div className="tip num" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
      <span className="sr" aria-live="polite">
        {cur != null && tip?.text}
      </span>
    </div>
  )
}

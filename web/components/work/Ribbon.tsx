import type { Card } from '../../../server/library/library.ts'
import { t } from '../../lib/i18n.ts'

export function Ribbon({ c }: { c: Card }) {
  const p = c.progress
  return p.percent == null || !p.seen || p.mode === 'once' ? null : (
    <div
      className="ribbon"
      role="progressbar"
      aria-valuenow={p.percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={t(`Avance de ${c.title}`, `Progress in ${c.title}`)}
    >
      <i style={{ width: `${p.percent}%` }} />
    </div>
  )
}

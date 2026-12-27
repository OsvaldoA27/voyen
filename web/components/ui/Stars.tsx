import { Star } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n.ts'

/** Media estrella por paso. Responde al instante y guarda cuando dejas de mover el control. */
export function Stars({
  value: saved,
  onChange,
  now,
}: {
  value: number | null
  onChange: (v: number | null) => void
  /** Dentro de un formulario no hay nada que agrupar: avisa en cada cambio. */
  now?: boolean
}) {
  const [value, setValue] = useState(saved)
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; v: number | null } | null>(null)
  useEffect(() => setValue(saved), [saved])
  const flush = () => {
    if (!pending.current) return
    clearTimeout(pending.current.timer)
    onChange(pending.current.v)
    pending.current = null
  }
  const change = (v: number | null) => {
    if (pending.current) clearTimeout(pending.current.timer)
    setValue(v)
    if (now) return onChange(v)
    pending.current = { v, timer: setTimeout(flush, 400) }
  }
  const row = (w: 'fill' | 'regular') => [1, 2, 3, 4, 5].map(i => <Star key={i} size={26} weight={w} />)
  return (
    <div className="row">
      <div className="stars">
        <span className="off" aria-hidden>
          {row('regular')}
        </span>
        <span className="on" aria-hidden style={{ width: `${(value ?? 0) * 20}%` }}>
          {row('fill')}
        </span>
        <input
          type="range"
          min={0}
          max={5}
          step={0.5}
          value={value ?? 0}
          aria-label={t('Calificación', 'Rating')}
          aria-valuetext={value ? t(`${value} de 5`, `${value} out of 5`) : t('Sin calificar', 'Not rated')}
          onBlur={flush}
          onChange={e => change(+e.target.value || null)}
        />
      </div>
      {value != null && (
        <button type="button" className="btn quiet small" onClick={() => change(null)}>
          {t('Quitar', 'Clear')}
        </button>
      )}
    </div>
  )
}

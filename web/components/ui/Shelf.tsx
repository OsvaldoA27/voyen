import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { t } from '../../lib/i18n.ts'

/** Fila horizontal de portadas. Se recorre con rueda, dedo, teclado o flechas. */
export function Shelf({
  title,
  more,
  wide,
  children,
}: {
  title: string
  more?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  const track = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: true })
  const measure = () => {
    const el = track.current!
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
  }
  useEffect(() => {
    const o = new ResizeObserver(measure)
    o.observe(track.current!)
    return () => o.disconnect()
  }, [children])
  const page = (dir: number) =>
    track.current!.scrollBy({
      left: dir * track.current!.clientWidth * 0.85,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  return (
    <section className="shelf">
      <div className="row between">
        <h2>{title}</h2>
        <div className="row">
          {more}
          {!(edge.start && edge.end) && (
            <div className="row arrows">
              <button
                className="btn quiet icon"
                disabled={edge.start}
                onClick={() => page(-1)}
                aria-label={t(`${title}: anteriores`, `${title}: previous`)}
              >
                <CaretLeft size={20} />
              </button>
              <button
                className="btn quiet icon"
                disabled={edge.end}
                onClick={() => page(1)}
                aria-label={t(`${title}: siguientes`, `${title}: next`)}
              >
                <CaretRight size={20} />
              </button>
            </div>
          )}
        </div>
      </div>
      <ul ref={track} className={wide ? 'wide' : undefined} onScroll={measure}>
        {children}
      </ul>
    </section>
  )
}

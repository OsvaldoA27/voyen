import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { CaretLeft, CaretRight, Pause, Play } from '@phosphor-icons/react'
import type { Card } from '../../../server/library/card.ts'
import type { Reason } from '../../../server/library/home.ts'
import { Advance, Open } from '../work/Advance.tsx'
import { Backdrop } from '../work/Backdrop.tsx'
import { Cover } from '../work/Cover.tsx'
import { Ribbon } from '../work/Ribbon.tsx'
import { today } from '../../lib/format.ts'
import { useEpisodeTitle } from '../../lib/spoilers.ts'
import { t } from '../../lib/i18n.ts'
import { kindName, kindUnit } from '../../lib/kinds.ts'
import { posLabel, whereAmI } from '../../lib/progress.ts'

const EVERY = 9000
type Slide = Card & { reason: Reason; genres: string[]; summary: string | null }
const days = (d: string) => Math.max(0, Math.round((Date.parse(today()) - Date.parse(d.slice(0, 10))) / 864e5))
function why(c: Slide) {
  const p = c.progress,
    left = p.total ? p.total - p.seen : 0
  switch (c.reason) {
    case 'last':
      return t('Donde te quedaste', 'Where you left off')
    case 'new':
      return t('Hay episodio nuevo', 'New episode out')
    case 'ending':
      return p.mode === 'position'
        ? t(`Te faltan ${left} ${kindUnit(c.kind)}s`, `${left} ${kindUnit(c.kind)}s left`)
        : left === 1
          ? t('Te falta uno para terminar', 'One left to finish')
          : t(`Te faltan ${left} para terminar`, `${left} left to finish`)
    case 'idle':
      return t(`No la tocas desde hace ${days(c.updatedAt)} días`, `Untouched for ${days(c.updatedAt)} days`)
    case 'planned':
      return t('De tus pendientes', 'From your list')
    default:
      return t('También vas en', 'Also in progress')
  }
}

/** Portada giratoria de Inicio. Gira sola hasta que la tocas; se detiene con el puntero, el foco o la pestaña oculta. */
export function Featured({ items }: { items: Slide[] }) {
  const name = useEpisodeTitle()
  const [id, setId] = useState(items[0].id),
    [auto, setAuto] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches),
    [hold, setHold] = useState(false),
    touch = useRef<number | null>(null)
  // Se recuerda la obra y no el lugar: anotar algo reordena la lista, pero no te cambia lo que miras.
  const at = Math.max(
      0,
      items.findIndex(x => x.id === id),
    ),
    c = items[at],
    p = c.progress,
    many = items.length > 1,
    running = auto && many && !hold
  const go = (n: number) => setId(items[(n + items.length) % items.length].id)
  const pick = (n: number) => {
    setAuto(false)
    go(n)
  }
  useEffect(() => {
    if (!running) return
    const next = items[(at + 1) % items.length]
    if (next.backdrop) new Image().src = next.backdrop
    const i = setInterval(() => document.hidden || go(at + 1), EVERY)
    return () => clearInterval(i)
  }, [running, at, items])
  return (
    <section
      className="lead"
      aria-roledescription={many ? t('carrusel', 'carousel') : undefined}
      aria-label={t('Para seguir', 'Pick up again')}
      onPointerEnter={e => e.pointerType === 'mouse' && setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={e => e.target.matches(':focus-visible') && setHold(true)}
      onBlur={() => setHold(false)}
      onClick={() => setAuto(false)}
      onTouchStart={e => (touch.current = e.touches[0].clientX)}
      onTouchEnd={e => {
        const d = e.changedTouches[0].clientX - (touch.current ?? 0)
        if (many && touch.current != null && Math.abs(d) > 56) pick(at + (d < 0 ? 1 : -1))
        touch.current = null
      }}
    >
      <div className="slide" key={c.id}>
        <Backdrop c={c} />
        <div className="body">
          <p className="why">{why(c)}</p>
          <Link href={`/obra/${c.id}`}>
            <h2>{c.title}</h2>
          </Link>
          <p className="where num">{p.number != null ? whereAmI(c, true) : whereAmI(c)}</p>
          <p className="soft next">
            {p.next?.number != null
              ? t(`Sigue ${posLabel(c.kind, p.next)}`, `Next up ${posLabel(c.kind, p.next)}`) +
                (name(p.next.title) ? `: ${name(p.next.title)}` : '')
              : p.total && p.number != null
                ? t(`de ${p.total}`, `of ${p.total}`)
                : ''}
          </p>
          <p className="muted small">
            {[kindName(c.kind), c.year, ...c.genres.slice(0, 2)].filter(Boolean).join(', ')}
          </p>
          {c.summary && <p className="soft about">{c.summary}</p>}
          <Ribbon c={c} />
          <div className="row wrap do">
            <Advance c={c} big />
            <Open c={c} big />
          </div>
        </div>
        {!c.backdrop && (
          <Link className="poster" href={`/obra/${c.id}`} tabIndex={-1} aria-hidden>
            <Cover src={c.cover} kind={c.kind} />
          </Link>
        )}
      </div>
      {many && (
        <div className="turns">
          <button className="btn quiet icon" aria-label={t('Anterior', 'Previous')} onClick={() => pick(at - 1)}>
            <CaretLeft size={20} />
          </button>
          {items.map((x, i) => (
            <button
              key={x.id}
              className={`turn ${running && i === at ? 'running' : ''}`}
              aria-label={x.title}
              aria-current={i === at}
              onClick={() => pick(i)}
            >
              <i />
            </button>
          ))}
          <button className="btn quiet icon" aria-label={t('Siguiente', 'Next')} onClick={() => pick(at + 1)}>
            <CaretRight size={20} />
          </button>
          <button
            className="btn quiet icon"
            aria-label={auto ? t('Detener el giro', 'Stop rotating') : t('Girar solo', 'Rotate')}
            onClick={e => {
              e.stopPropagation()
              setAuto(!auto)
            }}
          >
            {auto ? <Pause size={18} /> : <Play size={18} />}
          </button>
        </div>
      )}
    </section>
  )
}

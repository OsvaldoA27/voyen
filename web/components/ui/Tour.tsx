import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  GUIDES,
  closeGuide,
  enterGuide,
  markSeen,
  openGuide,
  seen,
  useGuides,
  type GuideId,
  type Step,
} from '../../lib/guides.ts'
import { t } from '../../lib/i18n.ts'
import { useMe } from '../../lib/session.ts'

/** El mismo ancla puede estar en la barra lateral y en la del teléfono: vale la que se ve. */
const target = (at?: string) =>
  !at
    ? undefined
    : [...document.querySelectorAll<HTMLElement>(`[data-guide="${at}"]`)].find(e => e.getClientRects().length)

/** La guía de una pantalla. Se pone donde ya estén cargados los datos que señala. */
export function Tour({ id }: { id: GuideId }) {
  const me = useMe(),
    { open } = useGuides(),
    guide: { auto?: boolean; steps: () => Step[] } = GUIDES[id]
  useEffect(() => enterGuide(id), [id])
  useEffect(() => {
    if (me && guide.auto && !seen(me, id)) openGuide(id)
  }, [id, me?.id])
  return open === id ? (
    <Spotlight
      steps={guide.steps}
      close={() => {
        closeGuide()
        markSeen(id)
      }}
    />
  ) : null
}

const GAP = 16,
  PAD = 6
function Spotlight({ steps: all, close }: { steps: () => Step[]; close: () => void }) {
  const [steps] = useState(() => all().filter(s => !s.at || target(s.at))),
    [i, setI] = useState(0),
    dialog = useRef<HTMLDialogElement>(null),
    spot = useRef<HTMLDivElement>(null),
    card = useRef<HTMLDivElement>(null),
    next = useRef<HTMLButtonElement>(null),
    step = steps[i],
    last = i === steps.length - 1
  useEffect(() => {
    if (!steps.length) return close()
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  useLayoutEffect(() => {
    if (!step) return
    const el = target(step.at)
    el?.scrollIntoView({ block: 'center' })
    const place = () => {
      const c = card.current!,
        s = spot.current!.style,
        W = innerWidth,
        H = innerHeight,
        w = c.offsetWidth,
        h = c.offsetHeight,
        r = el?.getBoundingClientRect(),
        within = (v: number, max: number) => Math.max(GAP, Math.min(v, max - GAP))
      let x = (W - w) / 2,
        y = (H - h) / 2
      if (r) {
        const side = r.right + GAP * 2 + w <= W && r.width < W / 3
        x = within(side ? r.right + GAP : r.left, W - w)
        y = side
          ? r.top
          : r.bottom + GAP * 2 + h <= H
            ? r.bottom + GAP
            : // Arriba, o encimada en la orilla si lo señalado ocupa casi toda la pantalla.
              r.top - GAP - h >= GAP
              ? r.top - GAP - h
              : H
        y = within(y, H - h)
      }
      c.style.translate = `${x}px ${y}px`
      s.translate = r ? `${r.left - PAD}px ${r.top - PAD}px` : `${W / 2}px ${H / 2}px`
      s.width = r ? `${r.width + PAD * 2}px` : '0'
      s.height = r ? `${r.height + PAD * 2}px` : '0'
      s.outlineWidth = r ? '2px' : '0'
    }
    place()
    // Las portadas cargan después y mueven la página.
    const watch = new ResizeObserver(place)
    watch.observe(document.body)
    addEventListener('resize', place)
    addEventListener('scroll', place, true)
    return () => {
      watch.disconnect()
      removeEventListener('resize', place)
      removeEventListener('scroll', place, true)
    }
  }, [i])
  useEffect(() => next.current?.focus(), [i])
  if (!step) return null
  const move = (n: number) => setI(Math.max(0, Math.min(steps.length - 1, i + n)))
  return (
    <dialog
      ref={dialog}
      className="guide"
      aria-label={t('Guía', 'Guide')}
      onCancel={e => {
        e.preventDefault()
        close()
      }}
      onKeyDown={e => {
        if (e.key === 'ArrowRight') move(1)
        if (e.key === 'ArrowLeft') move(-1)
      }}
    >
      <div className="spot" ref={spot} />
      <div className="guide-card" ref={card}>
        <div aria-live="polite">
          <h2>{step.title}</h2>
          <p className="soft">{step.text}</p>
        </div>
        <div className="row between">
          <span className="muted small num">{t(`${i + 1} de ${steps.length}`, `${i + 1} of ${steps.length}`)}</span>
          <div className="row">
            {i > 0 ? (
              <button className="btn quiet" onClick={() => move(-1)}>
                {t('Atrás', 'Back')}
              </button>
            ) : null}
            {!last && (
              <button className="btn quiet guide-skip" onClick={close}>
                {t('Omitir', 'Skip')}
              </button>
            )}
            <button className="btn main-action" ref={next} onClick={() => (last ? close() : move(1))}>
              {last ? t('Entendido', 'Got it') : t('Siguiente', 'Next')}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

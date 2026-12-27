import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Botón que abre opciones. Se cierra al elegir, al tocar fuera o con Escape, que devuelve el foco al botón. */
export function Menu({
  label,
  className,
  face,
  up,
  guide,
  children,
}: {
  label: string
  className: string
  face: ReactNode
  up?: boolean
  /** Ancla para las guías. */
  guide?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false),
    box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return
        box.current?.querySelector('button')?.focus()
      } else if (box.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    addEventListener('pointerdown', off)
    addEventListener('keydown', off)
    return () => {
      removeEventListener('pointerdown', off)
      removeEventListener('keydown', off)
    }
  }, [open])
  return (
    <div className={`menu ${up ? 'up' : ''}`} ref={box} data-guide={guide}>
      <button
        className={className}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {face}
      </button>
      {open && (
        <div
          onClick={() => {
            box.current?.querySelector('button')?.focus()
            setOpen(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}

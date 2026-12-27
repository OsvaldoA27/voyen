import { useEffect, useRef, type ReactNode } from 'react'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={e => {
        e.preventDefault()
        close()
      }}
      onMouseDown={e => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="stack">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
export function Confirm({
  title,
  text,
  action,
  run,
  close,
}: {
  title: string
  text: string
  action: string
  run: () => Promise<unknown>
  close: () => void
}) {
  const [busy, act] = useAct()
  return (
    <Modal title={title} close={close}>
      <p className="soft">{text}</p>
      <div className="actions">
        <button className="btn" onClick={close} autoFocus>
          {t('Cancelar', 'Cancel')}
        </button>
        <button
          className="btn danger"
          disabled={busy}
          onClick={async () => {
            if (await act(run)) close()
          }}
        >
          {action}
        </button>
      </div>
    </Modal>
  )
}

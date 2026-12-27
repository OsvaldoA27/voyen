import { useState } from 'react'
import { Check, Copy } from '@phosphor-icons/react'
import { t } from '../../lib/i18n.ts'

/** Texto para copiar. Sin conexión segura el navegador no deja copiar con un botón, así que también se selecciona entero. */
export function Code({ label, children }: { label?: string; children: string }) {
  const [done, setDone] = useState(false)
  return (
    <div>
      {label && <p className="legend">{label}</p>}
      <div className="code-box">
        <code className="code" tabIndex={0}>
          {children}
        </code>
        {!!navigator.clipboard && (
          <button
            type="button"
            className="btn quiet icon"
            aria-label={done ? t('Copiado', 'Copied') : t('Copiar', 'Copy')}
            onClick={async () => {
              await navigator.clipboard.writeText(children)
              setDone(true)
              setTimeout(() => setDone(false), 1500)
            }}
          >
            {done ? <Check size={18} /> : <Copy size={18} />}
          </button>
        )}
      </div>
    </div>
  )
}

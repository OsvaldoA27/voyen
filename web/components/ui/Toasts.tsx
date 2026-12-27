import { t } from '../../lib/i18n.ts'
import { dismiss, toast, useToasts } from '../../lib/toast.ts'

export function Toasts() {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {useToasts().map(x => (
        <div key={x.id} className="toast">
          <span className="grow">{x.text}</span>
          {x.undo ? (
            <button
              onClick={() => {
                dismiss(x.id)
                x.undo!()
              }}
            >
              {t('Deshacer', 'Undo')}
            </button>
          ) : (
            <button onClick={() => dismiss(x.id)}>{t('Cerrar', 'Close')}</button>
          )}
        </div>
      ))}
    </div>
  )
}

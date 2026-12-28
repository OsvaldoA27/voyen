import { useState } from 'react'
import { t } from '../../lib/i18n.ts'

const LONG = 420
/** Reseña de otra persona. Con spoilers no se lee sin pedirlo; una larga se abre completa con un botón. */
export function Review({ text, spoiler, title }: { text: string; spoiler: boolean; title: string }) {
  const [open, setOpen] = useState(false),
    hidden = spoiler && !open,
    long = text.length > LONG
  return (
    <div className="review">
      {hidden ? (
        <p className="soft">
          {t('Esta reseña cuenta partes de la trama.', 'This review gives away parts of the plot.')}
        </p>
      ) : (
        <p className="pre">{long && !open ? `${text.slice(0, LONG).replace(/\s+\S*$/, '')}...` : text}</p>
      )}
      {!open && (spoiler || long) && (
        <button className="link small" onClick={() => setOpen(true)}>
          {spoiler ? t('Leer de todos modos', 'Read anyway') : t('Leer completa', 'Read in full')}
          <span className="sr"> {title}</span>
        </button>
      )}
    </div>
  )
}

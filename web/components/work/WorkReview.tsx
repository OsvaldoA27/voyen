import { useState } from 'react'
import type { WorkDetail } from '../../../server/library/detail.ts'
import { Field } from '../ui/fields.tsx'
import { Tick } from '../ui/Tick.tsx'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

/** Lo que opinas para otros. Va aparte de las notas, que nunca salen de aquí. */
export function WorkReview({ w, save }: { w: WorkDetail; save: (b: object) => Promise<boolean> }) {
  const [text, setText] = useState(w.review)
  return (
    <section className="section">
      <h2>{t('Reseña', 'Review')}</h2>
      <Field label={t('Qué le dirías a alguien más', 'What you would tell someone else')}>
        <textarea className="input" value={text} onChange={e => setText(e.target.value)} maxLength={10000} />
      </Field>
      {(w.review || text) && (
        <Tick
          label={t('Tiene spoilers', 'Has spoilers')}
          checked={w.reviewSpoiler}
          save={async on => {
            if (!(await save({ reviewSpoiler: on }))) throw new Error(t('No se guardó', 'Not saved'))
          }}
        />
      )}
      <p className="muted small">
        {w.hidden
          ? t(
              'Esta obra está oculta: ni ella ni su reseña salen en tu página.',
              'This title is hidden: neither it nor its review appears on your page.',
            )
          : t(
              'Sale en tu página pública, si la tienes encendida.',
              'It appears on your public page, if you turned it on.',
            )}
      </p>
      {text.trim() !== w.review && (
        <div className="actions" style={{ justifyContent: 'flex-start' }}>
          <button
            className="btn main-action"
            onClick={async () => {
              if (await save({ review: text })) {
                setText(text.trim())
                toast(t('Reseña guardada', 'Review saved'))
              }
            }}
          >
            {t('Guardar reseña', 'Save review')}
          </button>
        </div>
      )}
    </section>
  )
}

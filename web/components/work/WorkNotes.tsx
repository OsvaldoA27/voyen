import { useState } from 'react'
import type { WorkDetail } from '../../../server/library/detail.ts'
import { Field } from '../ui/fields.tsx'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

export function WorkNotes({ w, save }: { w: WorkDetail; save: (b: object) => Promise<boolean> }) {
  const [notes, setNotes] = useState(w.notes),
    [tags, setTags] = useState(w.tags.join(', ')),
    dirty = notes !== w.notes || tags !== w.tags.join(', ')
  return (
    <section className="section">
      <h2>{t('Notas privadas', 'Private notes')}</h2>
      <Field label={t('Lo que quieras recordar', 'Anything you want to remember')}>
        <textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} maxLength={20000} />
      </Field>
      <Field label={t('Etiquetas, separadas por comas', 'Tags, separated by commas')}>
        <input className="input" value={tags} onChange={e => setTags(e.target.value)} />
      </Field>
      {dirty && (
        <div className="actions" style={{ justifyContent: 'flex-start' }}>
          <button
            className="btn main-action"
            onClick={async () => {
              const l = [
                ...new Set(
                  tags
                    .split(',')
                    .map((x: string) => x.trim())
                    .filter(Boolean),
                ),
              ]
              if (await save({ notes, tags: l })) {
                setNotes(notes.trim())
                setTags(l.join(', '))
                toast(t('Notas guardadas', 'Notes saved'))
              }
            }}
          >
            {t('Guardar notas', 'Save notes')}
          </button>
        </div>
      )}
    </section>
  )
}

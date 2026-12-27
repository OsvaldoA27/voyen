import { type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { Modal } from './Modal.tsx'
import { Field, FormActions } from './fields.tsx'
import { api, refresh } from '../lib/api.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { type Me } from '../lib/types.ts'

export function ManualWorkDialog({
  title,
  url,
  kind,
  close,
}: {
  title: string
  url: string
  kind: string
  close: () => void
}) {
  const [busy, act] = useAct(),
    [, go] = useLocation(),
    me = useQuery<Me>({ queryKey: ['me'], enabled: false }).data,
    num = (v: unknown) => (v ? Number(v) : null)
  return (
    <Modal title={t('Agregar a mano', 'Add by hand')} close={close}>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          const d = Object.fromEntries(new FormData(e.currentTarget))
          act(async () => {
            const { id } = await api('/works', 'POST', {
              status: 'planned',
              manual: {
                kind: d.kind,
                title: d.title,
                creator: d.creator,
                url: d.url,
                coverUrl: d.coverUrl,
                year: num(d.year),
                total: num(d.total),
              },
            })
            refresh()
            go(`/obra/${id}`)
          })
        }}
      >
        <Field label={t('Título', 'Title')}>
          <input className="input" name="title" required defaultValue={title} autoFocus maxLength={500} />
        </Field>
        <div className="fields">
          <Field label={t('Tipo', 'Type')}>
            <select className="input" name="kind" defaultValue={kind || 'movie'}>
              {me?.kinds.map(k => (
                <option key={k.slug} value={k.slug}>
                  {kindName(k.slug)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Año', 'Year')}>
            <input className="input" name="year" type="number" min={0} max={2200} />
          </Field>
          <Field label={t('Total de capítulos o páginas', 'Total chapters or pages')}>
            <input className="input" name="total" type="number" min={0} />
          </Field>
        </div>
        <Field label={t('Autor, director o canal', 'Author, director or channel')}>
          <input className="input" name="creator" maxLength={300} />
        </Field>
        <Field label={t('Enlace', 'Link')}>
          <input className="input" name="url" type="url" defaultValue={url} />
        </Field>
        <Field label={t('Dirección de la portada', 'Cover image address')}>
          <input className="input" name="coverUrl" type="url" />
        </Field>
        <FormActions close={close} submit={t('Agregar', 'Add')} busy={busy} />
      </form>
    </Modal>
  )
}

import { type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { WorkDetail } from '../../server/library.ts'
import { Modal } from './Modal.tsx'
import { Field, FormActions, Suggest } from './fields.tsx'
import { KindSelect, Select } from './Select.tsx'
import { api, refresh } from '../lib/api.ts'
import { useAct, useFacets } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { type Me } from '../lib/types.ts'

export function EditWorkDialog({ w, close }: { w: WorkDetail; close: () => void }) {
  const [busy, act] = useAct(),
    sagas = useFacets().data?.sagas,
    me = useQuery<Me>({ queryKey: ['me'], enabled: false }).data,
    n = (v: unknown) => (v === '' ? null : Number(v))
  return (
    <Modal title={t('Editar ficha', 'Edit details')} close={close}>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          const d = Object.fromEntries(new FormData(e.currentTarget))
          act(async () => {
            await api(`/works/${w.id}`, 'PATCH', {
              title: d.title,
              kind: d.kind,
              creator: d.creator,
              year: n(d.year),
              total: n(d.total),
              runtime: n(d.runtime),
              resumeUrl: d.resumeUrl,
              saga: d.saga,
              ended: d.ended === '' ? null : d.ended === '1',
              ...(d.coverUrl ? { coverUrl: d.coverUrl } : {}),
            })
            refresh()
            close()
          })
        }}
      >
        <Field label={t('Título', 'Title')}>
          <input className="input" name="title" required defaultValue={w.title} />
        </Field>
        <div className="fields">
          <KindSelect me={me} value={w.kind} />
          <Field label={t('Año', 'Year')}>
            <input className="input" name="year" type="number" min={0} max={2200} defaultValue={w.year ?? ''} />
          </Field>
          <Field label={t('Total', 'Total')}>
            <input className="input" name="total" type="number" min={0} defaultValue={w.total ?? ''} />
          </Field>
          <Field label={t('Minutos por unidad', 'Minutes per unit')}>
            <input className="input" name="runtime" type="number" min={0} step="any" defaultValue={w.runtime ?? ''} />
          </Field>
          <Select
            label={t('¿Ya terminó de publicarse?', 'Finished publishing?')}
            name="ended"
            defaultValue={w.ended == null ? '' : +w.ended}
            options={[
              ['', t('No sé', 'Not sure')],
              ['1', t('Sí', 'Yes')],
              ['0', t('Sigue saliendo', 'Still running')],
            ]}
          />
        </div>
        <Field label={t('Autor, director o canal', 'Author, director or channel')}>
          <input className="input" name="creator" defaultValue={w.creator ?? ''} />
        </Field>
        <Suggest
          label={t('Saga o franquicia', 'Saga or franchise')}
          name="saga"
          maxLength={100}
          defaultValue={w.saga ?? ''}
          options={sagas}
          placeholder={t('Reúne sus temporadas, películas y libros', 'Brings its seasons, movies and books together')}
        />
        <Field label={t('Enlace para seguir', 'Link to resume')}>
          <input className="input" name="resumeUrl" type="url" defaultValue={w.resumeUrl ?? ''} />
        </Field>
        <Field label={t('Dirección de una portada nueva', 'Address of a new cover')}>
          <input className="input" name="coverUrl" type="url" />
        </Field>
        <FormActions close={close} submit={t('Guardar', 'Save')} busy={busy} />
      </form>
    </Modal>
  )
}

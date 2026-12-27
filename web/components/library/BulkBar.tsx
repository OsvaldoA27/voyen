import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from '@phosphor-icons/react'
import type { Before } from '../../../server/library/bulk.ts'
import type { List } from '../../../server/library/lists.ts'
import { Confirm, Modal } from '../ui/Modal.tsx'
import { Select } from '../ui/Select.tsx'
import { Suggest } from '../ui/fields.tsx'
import { api, refresh } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { nf } from '../../lib/format.ts'
import { useAct, useFacets } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { STATUS, statusName } from '../../lib/progress.ts'
import { toast } from '../../lib/toast.ts'

const works = (n: number) => t(n === 1 ? '1 obra' : `${nf(n)} obras`, n === 1 ? '1 title' : `${nf(n)} titles`)

/** Lo que se puede hacer con las obras seleccionadas. */
export function BulkBar({
  ids,
  total,
  all,
  close,
}: {
  ids: number[]
  total: number
  /** Selecciona todo lo que cumple el filtro, también lo que no se ha cargado. */
  all: () => Promise<unknown>
  close: () => void
}) {
  const [open, setOpen] = useState<'edit' | 'remove' | null>(null),
    [busy, act] = useAct()
  return (
    <div className="bulk" role="region" aria-label={t('Obras seleccionadas', 'Selected titles')}>
      <button className="btn quiet icon" aria-label={t('Terminar de seleccionar', 'Stop selecting')} onClick={close}>
        <X size={20} />
      </button>
      <span className="grow num" role="status">
        {ids.length ? works(ids.length) : t('Elige obras', 'Pick titles')}
      </span>
      {ids.length < total && (
        <button className="btn quiet small" disabled={busy} onClick={() => act(all)}>
          {t(`Elegir las ${nf(total)}`, `Pick all ${nf(total)}`)}
        </button>
      )}
      <button className="btn quiet small danger" disabled={!ids.length} onClick={() => setOpen('remove')}>
        {t('Quitar', 'Remove')}
      </button>
      <button className="btn main-action small" disabled={!ids.length} onClick={() => setOpen('edit')}>
        {t('Cambiar', 'Change')}
      </button>
      {open === 'edit' && <BulkDialog ids={ids} close={() => setOpen(null)} done={close} />}
      {open === 'remove' && (
        <Confirm
          title={t(`¿Quitar ${works(ids.length)}?`, `Remove ${works(ids.length)}?`)}
          text={t(
            'Se borran también su historial, notas y calificación. No se puede deshacer.',
            'Their history, notes and ratings are deleted too. This cannot be undone.',
          )}
          action={t('Quitar', 'Remove')}
          close={() => setOpen(null)}
          run={async () => {
            await api('/bulk', 'POST', { ids, actions: [{ do: 'remove' }] })
            refresh()
            close()
          }}
        />
      )}
    </div>
  )
}
function BulkDialog({ ids, close, done }: { ids: number[]; close: () => void; done: () => void }) {
  const [busy, act] = useAct(),
    f = useFacets().data,
    lists = useQuery<List[]>({ queryKey: ['lists'], queryFn: () => api('/lists') }).data ?? [],
    same = ['', t('Sin cambio', 'No change')] as const
  return (
    <Modal title={t(`Cambiar ${works(ids.length)}`, `Change ${works(ids.length)}`)} close={close}>
      <form
        className="stack"
        onSubmit={e => {
          const d = formData(e)
          const actions = [
            d.status && { do: 'status', status: d.status },
            d.favorite && { do: 'favorite', on: d.favorite === '1' },
            d.tag && { do: 'tag', tag: d.tag },
            d.untag && { do: 'untag', tag: d.untag },
            d.list && { do: 'list', list: +d.list },
          ].filter(Boolean)
          if (!actions.length) return close()
          act(async () => {
            const { before } = await api<{ before: Before }>('/bulk', 'POST', { ids, actions })
            refresh()
            done()
            // Lo agregado a una lista se quita desde la lista: deshacer aquí solo devuelve estado, etiquetas y favoritas.
            const undo = d.status || d.favorite || d.tag || d.untag
            toast(
              t(`Listo: ${works(ids.length)}`, `Done: ${works(ids.length)}`),
              undo
                ? () =>
                    api('/bulk/undo', 'POST', before).then(
                      () => {
                        refresh()
                        toast(t('Deshecho', 'Undone'))
                      },
                      x => toast(x.message, undefined, true),
                    )
                : undefined,
            )
          })
        }}
      >
        <div className="fields">
          <Select
            label={t('Estado', 'Status')}
            name="status"
            options={[same, ...STATUS.map(s => [s, statusName(s)] as const)]}
          />
          <Select
            label={t('Favoritas', 'Favorites')}
            name="favorite"
            options={[same, ['1', t('Marcar', 'Mark')], ['0', t('Desmarcar', 'Unmark')]]}
          />
        </div>
        <Suggest label={t('Agregar etiqueta', 'Add tag')} name="tag" maxLength={40} options={f?.tags ?? []} />
        {!!f?.tags.length && (
          <Select label={t('Quitar etiqueta', 'Remove tag')} name="untag" options={[same, ...f.tags]} />
        )}
        {!!lists.length && (
          <Select
            label={t('Agregar a una lista', 'Add to a list')}
            name="list"
            options={[same, ...lists.map(l => [String(l.id), l.name] as const)]}
          />
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={close}>
            {t('Cancelar', 'Cancel')}
          </button>
          <button className="btn main-action" disabled={busy}>
            {t('Aplicar', 'Apply')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

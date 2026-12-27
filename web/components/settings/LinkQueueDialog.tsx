import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { unlinkedList } from '../../../server/sources/jobs.ts'
import { Modal } from '../ui/Modal.tsx'
import { Loading } from '../ui/states.tsx'
import { SourcePicker } from '../work/SourcePicker.tsx'
import { api, refresh } from '../../lib/api.ts'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'

/** Recorre las fichas que la búsqueda automática no se atrevió a enlazar: primero las que más registros tienen. */
export function LinkQueueDialog({ close }: { close: () => void }) {
  const [i, setI] = useState(0),
    // La lista se lee una vez: si cambiara al enlazar, el turno se movería.
    q = useQuery<ReturnType<typeof unlinkedList>>({
      queryKey: ['unlinked'],
      queryFn: () => api('/unlinked'),
      staleTime: Infinity,
      gcTime: 0,
    }),
    list = q.data ?? [],
    w = list[i]
  const end = () => {
    refresh()
    close()
  }
  const next = () => (i + 1 < list.length ? setI(i + 1) : end())
  return (
    <Modal title={t('¿Cuál de estas es?', 'Which one is it?')} close={end}>
      {!q.data ? (
        <Loading />
      ) : w ? (
        <>
          <div>
            <h3>{w.title}</h3>
            <p className="muted small num">
              {[
                kindName(w.kind),
                w.events === 1 ? t('1 registro', '1 entry') : t(`${nf(w.events)} registros`, `${nf(w.events)} entries`),
                t(`${i + 1} de ${nf(list.length)}`, `${i + 1} of ${nf(list.length)}`),
              ].join(', ')}
            </p>
          </div>
          <SourcePicker key={w.id} w={w} done={next} />
        </>
      ) : (
        <p>{t('No queda ninguna por enlazar.', 'Nothing left to link.')}</p>
      )}
      <div className="actions">
        <button className="btn" onClick={end}>
          {t('Cerrar', 'Close')}
        </button>
        {w && (
          <button className="btn" onClick={next}>
            {t('Saltar', 'Skip')}
          </button>
        )}
      </div>
    </Modal>
  )
}

import { useLocation } from 'wouter'
import type { WorkDetail } from '../../../server/library/detail.ts'
import { Modal } from '../ui/Modal.tsx'
import { SourcePicker } from './SourcePicker.tsx'
import { refresh } from '../../lib/api.ts'
import { t } from '../../lib/i18n.ts'

export function LinkSourceDialog({ w, close }: { w: WorkDetail; close: () => void }) {
  const [, go] = useLocation()
  return (
    <Modal title={t('Enlazar con una fuente', 'Link to a source')} close={close}>
      <p className="soft small">
        {t(
          'Completa portada, episodios y nombres alternos. Tu historial no cambia. Si ya tienes esa obra, se unen.',
          'Fills in cover, episodes and alternate names. Your history stays. If you already have that title, they are merged.',
        )}
      </p>
      <SourcePicker
        w={w}
        done={id => {
          close()
          if (id !== w.id) go(`/obra/${id}`)
          refresh()
        }}
      />
      <div className="actions">
        <button className="btn" onClick={close}>
          {t('Cerrar', 'Close')}
        </button>
      </div>
    </Modal>
  )
}

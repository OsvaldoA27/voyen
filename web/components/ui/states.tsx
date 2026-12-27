import { t } from '../../lib/i18n.ts'

export const Loading = () => (
  <div className="stack" aria-busy="true">
    <span className="sr" role="status">
      {t('Cargando', 'Loading')}
    </span>
    <div className="skel" />
    <div className="skel" />
    <div className="skel" />
  </div>
)
export const Failed = ({ error, retry }: { error: Error; retry: () => void }) => (
  <div className="empty" role="alert">
    <h2>{t('No se pudo cargar', 'Could not load')}</h2>
    <p className="soft">{error.message}</p>
    <button className="btn" onClick={retry}>
      {t('Reintentar', 'Retry')}
    </button>
  </div>
)

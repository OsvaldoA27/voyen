import { useState } from 'react'
import { Link } from 'wouter'
import type { HistoryItem } from '../../../server/library/library.ts'
import { Cover } from './Cover.tsx'
import { LogDialog } from './LogDialog.tsx'
import { Confirm } from '../ui/Modal.tsx'
import { api, refresh } from '../../lib/api.ts'
import { dateOf, nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { eventLabel } from '../../lib/progress.ts'

export function LogRow({ e, showWork = true }: { e: HistoryItem; showWork?: boolean }) {
  const [edit, setEdit] = useState(false),
    [del, setDel] = useState(false),
    what = eventLabel(e)
  const meta = [
    e.rating && t(`${nf(e.rating, 1)} de 5`, `${nf(e.rating, 1)} out of 5`),
    e.platform,
    e.companions && t(`con ${e.companions}`, `with ${e.companions}`),
    e.device,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li className="log">
      {showWork && (
        <Link href={`/obra/${e.workId}`} tabIndex={-1} aria-hidden>
          <Cover src={e.cover} kind={e.kind} size="sm" />
        </Link>
      )}
      <div className="grow">
        {showWork ? (
          <>
            <Link href={`/obra/${e.workId}`}>
              <h3>{e.title}</h3>
            </Link>
            {what && <p className="soft small">{what}</p>}
          </>
        ) : (
          <h3>{what || kindName(e.kind)}</h3>
        )}
        <p className="muted small">
          {[
            !showWork && (e.at ? dateOf(e.day!) : t('Fecha desconocida', 'Unknown date')),
            showWork && e.at && dateOf(e.at, { hour: 'numeric', minute: '2-digit' }),
            meta,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {e.note && (
          <p className="small pre" style={{ marginTop: 4 }}>
            {e.note}
          </p>
        )}
      </div>
      <div className="row" style={{ gap: 0 }}>
        <button
          className="btn quiet small"
          onClick={() => setEdit(true)}
          aria-label={t(`Editar ${e.title} ${what}`, `Edit ${e.title} ${what}`)}
        >
          {t('Editar', 'Edit')}
        </button>
        <button
          className="btn quiet small"
          onClick={() => setDel(true)}
          aria-label={t(`Borrar ${e.title} ${what}`, `Delete ${e.title} ${what}`)}
        >
          {t('Borrar', 'Delete')}
        </button>
      </div>
      {edit && (
        <LogDialog work={{ id: e.workId, kind: e.kind, title: e.title }} event={e} close={() => setEdit(false)} />
      )}
      {del && (
        <Confirm
          title={t('¿Borrar este registro?', 'Delete this entry?')}
          text={`${e.title} ${what}`}
          action={t('Borrar', 'Delete')}
          close={() => setDel(false)}
          run={async () => {
            await api(`/events/${e.id}`, 'DELETE')
            refresh()
          }}
        />
      )}
    </li>
  )
}

import { useState } from 'react'
import { Link } from 'wouter'
import { Plus } from '@phosphor-icons/react'
import type { Theirs } from '../../../server/social/follow.ts'
import { Cover } from '../work/Cover.tsx'
import { Rating } from '../ui/Rating.tsx'
import { api, refresh } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { toast } from '../../lib/toast.ts'

/** Deja pendiente una obra de otra persona, o lleva a la mía si ya la tengo. */
export function Take({ w, by }: { w: Theirs; by: string }) {
  const [busy, act] = useAct(),
    [got, setGot] = useState<number | null>(null),
    id = w.workId ?? got
  return id ? (
    <Link className="link small" href={`/obra/${id}`}>
      {t('Ya la tienes', 'You have it')}
      <span className="sr"> {w.title}</span>
    </Link>
  ) : (
    <button
      className="btn small"
      disabled={busy}
      onClick={() =>
        act(async () => {
          const r = await api('/receive', 'POST', { items: [w], action: 'planned', by })
          setGot(r.ids[0])
          refresh()
          toast(t(`Pendiente: ${w.title}`, `Saved for later: ${w.title}`))
        })
      }
    >
      <Plus size={16} aria-hidden />
      {t('Pendiente', 'Save')}
      <span className="sr"> {w.title}</span>
    </button>
  )
}
/** Portada con lo que esa persona opina y, si aplica, lo mío. */
export const TheirTile = ({ w, by, take, mine }: { w: Theirs; by: string; take?: boolean; mine?: boolean }) => (
  <li className="tile">
    <Cover src={w.src} kind={w.kind} />
    <div>
      <b>{w.title}</b>
      <span className="muted small num">{[kindName(w.kind), w.year].filter(Boolean).join(', ')}</span>
      {mine && w.mine?.rating != null ? (
        <span className="small num versus">
          {t(`Tú ${nf(w.mine.rating, 1)}`, `You ${nf(w.mine.rating, 1)}`)}
          <span className="soft">{`${by} ${nf(w.rating!, 1)}`}</span>
        </span>
      ) : (
        <Rating value={w.rating} />
      )}
      {take && (
        <div className="take">
          <Take w={w} by={by} />
        </div>
      )}
    </div>
  </li>
)

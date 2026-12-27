import { useState } from 'react'
import { CaretRight, Check } from '@phosphor-icons/react'
import type { WorkDetail } from '../../../server/library/library.ts'
import { undo } from '../../lib/actions.ts'
import { api, refresh } from '../../lib/api.ts'
import { dateOf, nf, today } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { useEpisodeTitle } from '../../lib/spoilers.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

export function SeasonList({ w, s, open }: { w: WorkDetail; s: number; open: boolean }) {
  const us = w.units.filter(u => u.season === s),
    seen = us.filter(u => u.seen).length,
    aired = us.filter(u => !u.airDate || u.airDate <= today()),
    [busy, act] = useAct(),
    [show, setShow] = useState(open)
  const pod = w.kind === 'podcast',
    list = pod ? [...us].reverse() : us
  const log = (b: object) =>
    act(async () => {
      const r = await api(`/works/${w.id}/events`, 'POST', { season: s, ...b })
      refresh()
      toast(t('Anotado', 'Logged'), () => undo(r.id))
    })
  const toggle = (u: (typeof us)[number]) => {
    if (!u.seen) return log({ number: u.number, label: u.title, at: new Date().toISOString() })
    u.eventId
      ? act(async () => {
          await api(`/events/${u.eventId}`, 'DELETE')
          refresh()
        })
      : toast(t('Es parte de un rango. Edítalo en el historial', 'It is part of a range. Edit it in the history'))
  }
  // "Hasta aquí" no inventa fechas: solo dice que ya lo habías visto.
  const upTo = (n: number) => {
    const f = us.find(u => !u.seen)!
    log({ numberFrom: f.number, number: n, at: null })
  }
  const name = useEpisodeTitle()
  return (
    <details className="season" open={show} onToggle={e => setShow(e.currentTarget.open)}>
      <summary>
        <CaretRight className="caret" size={16} aria-hidden />
        <h3 className="grow">
          {pod
            ? t('Todos los episodios', 'All episodes')
            : s
              ? t(`Temporada ${s}`, `Season ${s}`)
              : t('Especiales', 'Specials')}
        </h3>
        <span className="muted small num">
          {seen}/{us.length}
        </span>
      </summary>
      {show && (
        <>
          {!pod && seen < aired.length && aired.length > 1 && (
            <button className="btn quiet small" disabled={busy} onClick={() => upTo(aired.at(-1)!.number)}>
              {t('Ya había visto toda la temporada', 'I had already seen the whole season')}
            </button>
          )}
          <ul style={{ paddingBottom: 12 }}>
            {list.slice(0, pod ? 100 : undefined).map(u => {
              const future = !!u.airDate && u.airDate > today(),
                title = pod ? u.title : name(u.title, u.seen)
              return (
                <li key={u.number} className="ep">
                  <button
                    className="check"
                    aria-pressed={u.seen}
                    disabled={busy || future}
                    onClick={() => toggle(u)}
                    aria-label={t(
                      `Episodio ${u.number}${title ? `, ${title}` : ''}`,
                      `Episode ${u.number}${title ? `, ${title}` : ''}`,
                    )}
                  >
                    <Check size={16} weight="bold" />
                  </button>
                  <span className="n num">{nf(u.number)}</span>
                  <span className="grow clip">{title}</span>
                  {!u.seen && !future && !pod && us.find((x: (typeof us)[number]) => !x.seen)!.number < u.number && (
                    <button
                      className="btn quiet small upto"
                      onClick={() => upTo(u.number)}
                      aria-label={t(`Ya había visto hasta el ${u.number}`, `I had seen up to ${u.number}`)}
                    >
                      {t('Hasta aquí', 'Up to here')}
                    </button>
                  )}
                  {u.airDate && (
                    <span className="muted small num">
                      {dateOf(u.airDate, { day: 'numeric', month: 'short', year: '2-digit' })}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </details>
  )
}

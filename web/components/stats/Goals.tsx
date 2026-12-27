import { useState } from 'react'
import type { stats } from '../../../server/library/stats.ts'
import { Modal } from '../ui/Modal.tsx'
import { Field, FormActions } from '../ui/fields.tsx'
import { api, qc, refresh } from '../../lib/api.ts'
import { nf, today } from '../../lib/format.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { kindPlural } from '../../lib/kinds.ts'
import { useMe } from '../../lib/session.ts'

type Goal = ReturnType<typeof stats>['goals'][number]
const pace = (g: Goal, current: boolean) => {
  if (g.done >= g.target) return t('meta cumplida', 'goal reached')
  if (!current) return t(`faltaron ${g.target - g.done}`, `${g.target - g.done} short`)
  const d = g.done - g.expected
  return d > 0
    ? t(`vas ${d} adelante`, `${d} ahead`)
    : d < 0
      ? t(`vas ${-d} atrás`, `${-d} behind`)
      : t('vas a tiempo', 'on track')
}
/** Cuántas obras quieres terminar en el año. Opcional: sin metas solo queda el botón. */
export function Goals({ goals, year }: { goals: Goal[]; year: number | null }) {
  const me = useMe(),
    [open, setOpen] = useState(false),
    [busy, act] = useAct(),
    now = +today().slice(0, 4)
  if (!me) return null
  return (
    <section className="section">
      <div className="row between">
        <h2>{t(`Metas de ${year ?? now}`, `Goals for ${year ?? now}`)}</h2>
        <button className="btn quiet small" onClick={() => setOpen(true)}>
          {goals.length ? t('Cambiar', 'Change') : t('Poner una meta', 'Set a goal')}
        </button>
      </div>
      {!!goals.length && (
        <ul className="bars goals">
          {goals.map(g => (
            <li key={g.kind}>
              <div className="row between">
                <span>
                  {kindPlural(g.kind)} <span className="muted small">{pace(g, (year ?? now) === now)}</span>
                </span>
                <span className="num soft">
                  {t(`${nf(g.done)} de ${nf(g.target)}`, `${nf(g.done)} of ${nf(g.target)}`)}
                </span>
              </div>
              <div className="ribbon" aria-hidden>
                {g.done > 0 && <i style={{ width: `${Math.min(100, (g.done / g.target) * 100)}%` }} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Modal title={t('Metas del año', 'Goals for the year')} close={() => setOpen(false)}>
          <p className="soft">
            {t(
              'Cuántas obras quieres terminar. Deja vacío lo que no quieras contar.',
              'How many titles you want to finish. Leave empty what you do not want to count.',
            )}
          </p>
          <form
            onSubmit={e => {
              const d = formData(e)
              act(async () => {
                await api('/me/settings', 'PATCH', {
                  goals: Object.fromEntries(
                    Object.entries(d)
                      .filter(([, v]) => +v > 0)
                      .map(([k, v]) => [k, +v]),
                  ),
                })
                await qc.invalidateQueries({ queryKey: ['me'] })
                refresh()
                setOpen(false)
              })
            }}
          >
            <div className="fields">
              {me.kinds
                .filter(k => k.slug !== 'channel' && k.slug !== 'podcast')
                .slice(0, 20)
                .map(k => (
                  <Field key={k.slug} label={kindPlural(k.slug)}>
                    <input
                      className="input"
                      name={k.slug}
                      type="number"
                      min={0}
                      max={9999}
                      defaultValue={me.settings.goals?.[k.slug] ?? ''}
                    />
                  </Field>
                ))}
            </div>
            <FormActions close={() => setOpen(false)} submit={t('Guardar', 'Save')} busy={busy} />
          </form>
        </Modal>
      )}
    </section>
  )
}

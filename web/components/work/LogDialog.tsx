import { useState, type FormEvent } from 'react'
import { DeviceMobile } from '@phosphor-icons/react'
import type { Card } from '../../../server/library/card.ts'
import type { HistoryItem } from '../../../server/library/history.ts'
import { People } from '../social/People.tsx'
import { useProfiles } from '../../lib/profile.ts'
import { useMe } from '../../lib/session.ts'
import { Modal } from '../ui/Modal.tsx'
import { Stars } from '../ui/Stars.tsx'
import { Field, FormActions, Suggest } from '../ui/fields.tsx'
import { undo } from '../../lib/actions.ts'
import { api, refresh } from '../../lib/api.ts'
import { today } from '../../lib/format.ts'
import { useAct, useFacets } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { kindMode, kindUnit } from '../../lib/kinds.ts'
import { toast } from '../../lib/toast.ts'

const local = (iso: string) => {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
}
const n = (v: FormDataEntryValue | null) => (v == null || v === '' ? null : Number(v))

export function LogDialog({
  work,
  event,
  close,
}: {
  work: { id: number; kind: string; title: string; progress?: Card['progress'] }
  event?: HistoryItem
  close: () => void
}) {
  const mode = kindMode(work.kind),
    f = useFacets().data,
    [busy, act] = useAct(),
    next = work.progress?.next
  const [when, setWhen] = useState(event ? (event.at ? 'date' : 'unknown') : 'now'),
    [plat, setPlat] = useState(event?.platform ?? ''),
    [rating, setRating] = useState(event?.rating ?? null),
    [who, setWho] = useState<number[]>([]),
    me = useMe(),
    // Quien no permite que anoten por él no aparece.
    people = (useProfiles(!event && (me?.profiles ?? 1) > 1).data ?? []).filter(p => p.id !== me!.id && p.together)
  const unit = kindUnit(work.kind),
    // Lo que se ve de una vez ya tiene la calificación de su ficha.
    rated = mode === 'episodes' || mode === 'count'
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const d = new FormData(e.currentTarget),
      s = (k: string) => String(d.get(k) ?? '').trim() || null
    const mins = d.has('hours') || d.has('mins') ? (n(d.get('hours')) ?? 0) * 60 + (n(d.get('mins')) ?? 0) : 0
    const body = {
      season: n(d.get('season')),
      number: n(d.get('number')),
      numberFrom: n(d.get('from')),
      label: s('label'),
      platform: plat.trim() || null,
      device: s('device'),
      companions: s('companions'),
      note: s('note'),
      url: s('url'),
      ...(rated && { rating }),
      at:
        when === 'now'
          ? new Date().toISOString()
          : when === 'date'
            ? new Date(String(d.get('at'))).toISOString()
            : null,
      ...(mins || !event ? { minutes: mins || null } : {}),
    }
    act(async () => {
      if (event) {
        await api(`/events/${event.id}`, 'PATCH', body)
        toast(t('Cambio guardado', 'Change saved'))
      } else {
        const r = await api(
          `/works/${work.id}/${who.length ? 'together' : 'events'}`,
          'POST',
          who.length ? { ...body, with: who } : body,
        )
        toast(t(`Anotado: ${work.title}`, `Logged: ${work.title}`), () => undo(r.id, !!who.length))
      }
      refresh()
      close()
    })
  }
  return (
    <Modal title={event ? t('Editar registro', 'Edit entry') : work.title} close={close}>
      <form onSubmit={submit}>
        {mode === 'episodes' || mode === 'count' ? (
          <div className="fields">
            {mode === 'episodes' && (
              <Field label={t('Temporada', 'Season')}>
                <input
                  className="input"
                  name="season"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={event ? (event.season ?? '') : (next?.season ?? work.progress?.season ?? 1)}
                />
              </Field>
            )}
            <Field label={t(`Desde (opcional)`, `From (optional)`)}>
              <input
                className="input"
                name="from"
                type="number"
                min={0}
                step="any"
                defaultValue={event?.numberFrom ?? ''}
              />
            </Field>
            <Field label={unit ? unit.charAt(0).toUpperCase() + unit.slice(1) : t('Número', 'Number')}>
              <input
                className="input"
                name="number"
                type="number"
                min={0}
                step="any"
                autoFocus
                required={!event && work.kind !== 'channel'}
                defaultValue={event ? (event.number ?? '') : (next?.number ?? '')}
              />
            </Field>
          </div>
        ) : mode === 'position' ? (
          <Field label={t(`¿En qué ${unit} vas?`, `What ${unit} are you on?`)}>
            <input
              className="input"
              name="number"
              type="number"
              min={1}
              step={1}
              max={work.progress?.total ?? undefined}
              required
              autoFocus
              defaultValue={event?.number ?? ''}
              placeholder={
                work.progress?.number
                  ? t(`Lo último: ${work.progress.number}`, `Last: ${work.progress.number}`)
                  : undefined
              }
            />
            {event && <input type="hidden" name="from" value={event.numberFrom ?? ''} />}
          </Field>
        ) : null}
        {(work.kind === 'channel' || mode === 'once' || event?.label) && (
          <Suggest
            label={mode === 'once' ? t('Versión, opcional', 'Version, optional') : t('Título', 'Title')}
            name="label"
            maxLength={500}
            defaultValue={event?.label ?? ''}
            options={
              mode === 'once'
                ? [t('Extendida', 'Extended'), t('Del director', "Director's cut"), t('Doblada', 'Dubbed'), 'IMAX']
                : []
            }
          />
        )}
        {mode === 'time' && (
          <div className="fields">
            <Field label={t('Horas', 'Hours')}>
              <input
                className="input"
                name="hours"
                type="number"
                min={0}
                step="any"
                autoFocus
                defaultValue={event ? Math.floor(event.minutes / 60) : ''}
              />
            </Field>
            <Field label={t('Minutos', 'Minutes')}>
              <input
                className="input"
                name="mins"
                type="number"
                min={0}
                max={59}
                defaultValue={event ? Math.round(event.minutes % 60) : ''}
              />
            </Field>
          </div>
        )}
        <fieldset className="chips">
          <legend className="legend" style={{ marginBottom: 6 }}>
            {t('Cuándo', 'When')}
          </legend>
          {(
            [
              ...(event ? [] : [['now', t('Ahora', 'Now')]]),
              ['date', t('Otra fecha', 'Another date')],
              ['unknown', t('No recuerdo', "Don't remember")],
            ] as [string, string][]
          ).map(([k, l]) => (
            <button type="button" key={k} className="chip" aria-pressed={when === k} onClick={() => setWhen(k)}>
              {l}
            </button>
          ))}
        </fieldset>
        {when === 'date' && (
          <Field label={t('Fecha y hora', 'Date and time')}>
            <input
              className="input"
              name="at"
              type="datetime-local"
              required
              max={`${today()}T23:59`}
              defaultValue={local(event?.at ?? new Date().toISOString())}
            />
          </Field>
        )}
        <div className="stack" style={{ gap: 8 }}>
          <Suggest
            label={t('Dónde', 'Where')}
            options={f?.platforms}
            value={plat}
            onChange={e => setPlat(e.target.value)}
            placeholder={t('Netflix, cine, Kindle', 'Netflix, cinema, Kindle')}
            maxLength={80}
          />
          {!!f?.platforms.length && (
            <div className="chips">
              {f.platforms.slice(0, 5).map(p => (
                <button
                  type="button"
                  key={p}
                  className="chip"
                  aria-pressed={plat === p}
                  onClick={() => setPlat(plat === p ? '' : p)}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
        {!!people.length && (
          <People
            label={t(
              '¿Lo vimos juntos? También se anota en su diario',
              'Watched together? It is logged in their diary too',
            )}
            people={people}
            value={who}
            onChange={setWho}
          />
        )}
        <details open={!!(event?.companions || event?.device || event?.note || event?.rating)}>
          <summary className="soft">
            <DeviceMobile size={18} aria-hidden />
            {t('Más detalles', 'More details')}
          </summary>
          <div className="stack" style={{ paddingTop: 8 }}>
            <div className="fields">
              <Suggest
                label={t('Con quién', 'With whom')}
                name="companions"
                options={f?.companions}
                defaultValue={event?.companions ?? ''}
                maxLength={200}
              />
              <Suggest
                label={t('Dispositivo', 'Device')}
                name="device"
                options={f?.devices}
                defaultValue={event?.device ?? ''}
                maxLength={80}
              />
              {mode !== 'time' && (
                <Field label={t('Minutos (si no, se estima)', 'Minutes (otherwise estimated)')}>
                  <input
                    className="input"
                    name="mins"
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={event && !event.estimated ? event.minutes : ''}
                  />
                </Field>
              )}
            </div>
            {rated && (
              <div className="field">
                <span>{t('Calificación de esta parte', 'Rating for this part')}</span>
                <Stars value={rating} onChange={setRating} now />
              </div>
            )}
            <Field label={t('Enlace', 'Link')}>
              <input className="input" name="url" type="url" defaultValue={event?.url ?? ''} />
            </Field>
            <Field label={t('Nota', 'Note')}>
              <textarea className="input" name="note" defaultValue={event?.note ?? ''} maxLength={5000} />
            </Field>
          </div>
        </details>
        <FormActions close={close} submit={t('Guardar', 'Save')} busy={busy} />
      </form>
    </Modal>
  )
}

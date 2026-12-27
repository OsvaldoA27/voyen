import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, X } from '@phosphor-icons/react'
import type { List } from '../../../server/library/lists.ts'
import type { MyProfile, Section } from '../../../server/social/profile.ts'
import { Code } from '../ui/Code.tsx'
import { External } from '../ui/External.tsx'
import { Tick } from '../ui/Tick.tsx'
import { Field } from '../ui/fields.tsx'
import { api, qc } from '../../lib/api.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { isPrivate, useHosted, useMe, usePublicBase } from '../../lib/session.ts'
import { toast } from '../../lib/toast.ts'

const sections = (): [Section, string, string][] => [
  ['favorites', t('Favoritas', 'Favorites'), t('Las que marcas con el corazón', 'The ones you mark with the heart')],
  ['now', t('En curso', 'In progress'), t('Qué estás viendo y dónde vas', 'What you are on and how far')],
  ['reviews', t('Reseñas', 'Reviews'), t('Tus notas privadas nunca salen', 'Your private notes never appear')],
  [
    'ratings',
    t('Calificaciones', 'Ratings'),
    t('Hacen falta para que alguien compare gustos contigo', 'Needed for others to compare tastes with you'),
  ],
  [
    'history',
    t('Historial', 'History'),
    t('Solo el día, nunca la hora ni con quién', 'Only the day, never the time or company'),
  ],
  ['planned', t('Lo que quieres ver', 'What you want to watch'), t('Tus pendientes', 'Your planned titles')],
  ['numbers', t('Números del año', 'Year in numbers'), t('Tiempo por día y por tipo', 'Time per day and type')],
  ['lists', t('Listas', 'Lists'), t('Solo las que elijas', 'Only the ones you pick')],
]

/** Tu página para compartir: dirección, enlaces y qué se ve. Nace apagada. */
export function PublicPageSection() {
  const q = useQuery<MyProfile>({ queryKey: ['public-me'], queryFn: () => api('/me/public'), staleTime: Infinity }),
    lists = useQuery<List[]>({ queryKey: ['lists'], queryFn: () => api('/lists') }),
    base = usePublicBase(),
    hosted = useHosted(),
    me = useMe(),
    [busy, act] = useAct(),
    [d, setD] = useState<MyProfile>()
  useEffect(() => setD(q.data), [q.data])
  if (!d) return null
  const set = (b: Partial<MyProfile>) => setD({ ...d, ...b }),
    link = (i: number, b: object) => set({ links: d.links.map((l, j) => (j === i ? { ...l, ...b } : l)) }),
    saved = q.data!,
    // En la nube, la dirección de la cuenta lleva a la página de quien la creó: es más corta para compartir.
    url = hosted && me?.id === 1 ? base : `${base}/u/${saved.handle}`
  return (
    <section id="pagina">
      <h2>{t('Tu página pública', 'Your public page')}</h2>
      <p className="soft">
        {t(
          'Una sola dirección con lo que ves y tus enlaces, para pasarla a quien quieras. Cualquiera que la tenga puede abrirla sin cuenta.',
          'One address with what you watch and your links, to give to anyone you like. Anyone who has it can open it without an account.',
        )}
      </p>
      {saved.live && (
        <div className="stack" style={{ gap: 8 }}>
          <Code>{url}</Code>
          <div className="row wrap">
            <External className="btn" href={`/u/${saved.handle}`}>
              {t('Ver mi página', 'View my page')}
            </External>
          </div>
          {isPrivate(base) && (
            <p className="notice small">
              {t(
                'Este Voyen solo se abre desde tu red. Quien esté fuera no podrá ver la página.',
                'This Voyen only opens from your network. People outside cannot see the page.',
              )}
            </p>
          )}
        </div>
      )}
      <form
        className="stack"
        onSubmit={e => {
          e.preventDefault()
          act(async () => {
            await api('/me/public', 'PUT', { ...d, links: d.links.filter(l => l.label.trim() || l.url.trim()) })
            await qc.invalidateQueries({ queryKey: ['public-me'] })
            toast(d.live ? t('Página guardada', 'Page saved') : t('Guardada, sigue apagada', 'Saved, still off'))
          })
        }}
      >
        <label className="tick">
          <input type="checkbox" checked={d.live} onChange={e => set({ live: e.target.checked })} />
          {t('Encender mi página', 'Turn my page on')}
        </label>
        <Field label={t('Dirección', 'Address')}>
          <span className="prefixed">
            <span className="muted" aria-hidden>
              /u/
            </span>
            <input
              className="input"
              value={d.handle}
              required
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9][A-Za-z0-9\-]*[A-Za-z0-9]"
              title={t('Letras sin acento, números y guiones', 'Unaccented letters, numbers and hyphens')}
              autoCapitalize="none"
              spellCheck={false}
              onChange={e => set({ handle: e.target.value })}
            />
          </span>
        </Field>
        <Field label={t('Sobre ti, opcional', 'About you, optional')}>
          <textarea className="input" maxLength={300} value={d.bio} onChange={e => set({ bio: e.target.value })} />
        </Field>
        <fieldset className="stack plainset" style={{ gap: 4 }}>
          <legend className="legend">{t('Qué se ve', 'What is shown')}</legend>
          {sections().map(([k, label, about]) => (
            <label key={k} className="tick">
              <input
                type="checkbox"
                checked={d.sections.includes(k)}
                onChange={e =>
                  set({ sections: e.target.checked ? [...d.sections, k] : d.sections.filter(x => x !== k) })
                }
              />
              <span>
                {label}
                <span className="muted small" style={{ display: 'block' }}>
                  {about}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {d.sections.includes('lists') && !!lists.data?.length && (
          <div className="stack sublist" style={{ gap: 0 }} role="group" aria-label={t('Qué listas', 'Which lists')}>
            {lists.data.map(l => (
              <Tick
                key={l.id}
                label={l.name}
                checked={l.public}
                save={async on => {
                  await api(`/lists/${l.id}`, 'PATCH', { public: on })
                  await lists.refetch()
                }}
              />
            ))}
          </div>
        )}
        <fieldset className="stack plainset" style={{ gap: 12 }}>
          <legend className="legend">{t('Tus enlaces', 'Your links')}</legend>
          {d.links.map((l, i) => (
            <div key={i} className="linkrow">
              <input
                className="input"
                aria-label={t(`Nombre del enlace ${i + 1}`, `Name of link ${i + 1}`)}
                placeholder={t('Nombre', 'Name')}
                required
                maxLength={40}
                value={l.label}
                onChange={e => link(i, { label: e.target.value })}
              />
              <input
                className="input"
                type="url"
                aria-label={t(`Dirección del enlace ${i + 1}`, `Address of link ${i + 1}`)}
                placeholder="https://"
                required
                maxLength={500}
                value={l.url}
                onChange={e => link(i, { url: e.target.value })}
              />
              <button
                type="button"
                className="btn quiet icon"
                aria-label={t(`Quitar el enlace ${i + 1}`, `Remove link ${i + 1}`)}
                onClick={() => set({ links: d.links.filter((_, j) => j !== i) })}
              >
                <X size={18} />
              </button>
            </div>
          ))}
          {d.links.length < 10 && (
            <button
              type="button"
              className="btn"
              style={{ justifySelf: 'start' }}
              onClick={() => set({ links: [...d.links, { label: '', url: '' }] })}
            >
              <Plus size={18} aria-hidden />
              {t('Agregar enlace', 'Add link')}
            </button>
          )}
        </fieldset>
        <label className="tick">
          <input type="checkbox" checked={d.index} onChange={e => set({ index: e.target.checked })} />
          {t('Permitir que aparezca en buscadores', 'Let search engines list it')}
        </label>
        <button className="btn main-action" style={{ justifySelf: 'start' }} disabled={busy}>
          {t('Guardar página', 'Save page')}
        </button>
      </form>
    </section>
  )
}

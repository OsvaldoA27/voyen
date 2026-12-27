import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'wouter'
import type { Shared } from '../../server/social/shares.ts'
import { Cover } from '../components/work/Cover.tsx'
import { Rating } from '../components/ui/Rating.tsx'
import { Field } from '../components/ui/fields.tsx'
import { Loading } from '../components/ui/states.tsx'
import { countOf } from '../components/library/ListsView.tsx'
import { api, refresh } from '../lib/api.ts'
import { formData } from '../lib/form.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { toast } from '../lib/toast.ts'

type Got = Omit<Shared, 'items'> & { items: (Shared['items'][number] & { workId: number | null; known: boolean })[] }
/** Revisar lo que alguien compartió antes de agregarlo. Abrir la página no cambia nada. */
export default function Receive() {
  const [sp, setSp] = useSearchParams(),
    url = sp.get('de') ?? '',
    [file, setFile] = useState<unknown>(null),
    [off, setOff] = useState<Set<number>>(new Set()),
    [, go] = useLocation(),
    [busy, act] = useAct()
  const q = useQuery<Got>({
      queryKey: ['receive', url, file],
      queryFn: () => api('/receive/preview', 'POST', file ? { file } : { url }),
      enabled: !!(url || file),
      retry: false,
      staleTime: Infinity,
    }),
    d = q.data,
    fresh = d?.items.filter(i => !i.workId && i.known) ?? [],
    chosen = d?.items.filter(i => i.known && !off.has(i.n)) ?? []
  const take = (action: 'planned' | 'done', list?: string) =>
    act(async () => {
      // A la lista va todo lo elegido; si no, lo que ya tienes no hace falta tocarlo.
      const send = list ? chosen : chosen.filter(i => !i.workId)
      const r = await api('/receive', 'POST', { items: send, action, by: d!.by, list })
      refresh()
      toast(t(`Se agregó: ${countOf(send.length)}`, `Added: ${countOf(send.length)}`))
      go(r.list ? `/lista/${r.list}` : send.length === 1 ? `/obra/${r.ids[0]}` : '/biblioteca?status=planned')
    })
  const add = chosen.filter(i => !i.workId).length
  return (
    <div className="page">
      <header>
        <div>
          <h1>{d ? d.title : t('Recibir una recomendación', 'Receive a recommendation')}</h1>
          {d && (
            <p className="soft" style={{ marginTop: 8 }}>
              {[d.by && t(`De ${d.by}`, `From ${d.by}`), countOf(d.items.length)].filter(Boolean).join(', ')}
            </p>
          )}
          {d?.message && (
            <p className="pre" style={{ marginTop: 8, maxWidth: '64ch' }}>
              {d.message}
            </p>
          )}
        </div>
      </header>
      {q.isFetching ? (
        <Loading />
      ) : d ? (
        <>
          <div className="row wrap">
            <button className="btn main-action" disabled={busy || !add} onClick={() => take('planned')}>
              {t(`Dejar pendientes (${add})`, `Save for later (${add})`)}
            </button>
            {d.kind === 'list' && (
              <button className="btn" disabled={busy || !chosen.length} onClick={() => take('planned', d.title)}>
                {t('Guardar como lista', 'Save as a list')}
              </button>
            )}
            <button className="btn quiet" disabled={busy || !add} onClick={() => take('done')}>
              {t('Ya terminé estas', 'Already finished these')}
            </button>
          </div>
          {!fresh.length && (
            <p className="soft" role="status">
              {t('Ya tienes todo esto en tu biblioteca.', 'You already have all of this in your library.')}
            </p>
          )}
          <ul className="list">
            {d.items.map(i => (
              <li key={i.n} className="item">
                {d.items.length > 1 && (
                  <input
                    type="checkbox"
                    className="box"
                    aria-label={t(`Incluir ${i.title}`, `Include ${i.title}`)}
                    disabled={!i.known}
                    checked={i.known && !off.has(i.n)}
                    onChange={() =>
                      setOff(s => {
                        const n = new Set(s)
                        n.delete(i.n) || n.add(i.n)
                        return n
                      })
                    }
                  />
                )}
                <Cover src={i.workId ? `/api/covers/${i.workId}` : i.coverUrl} kind={i.kind} size="sm" />
                <div className="grow">
                  <h3 className="clip">{i.title}</h3>
                  <p className="soft small clip">{[kindName(i.kind), i.year, i.creator].filter(Boolean).join(', ')}</p>
                  {i.note && <p className="small">{i.note}</p>}
                  {!i.known && (
                    <p className="muted small">
                      {t(
                        'Tu Voyen no tiene este tipo. Créalo en Ajustes',
                        'Your Voyen lacks this type. Create it in Settings',
                      )}
                    </p>
                  )}
                </div>
                <Rating value={i.rating} />
                {i.workId && (
                  <Link className="btn quiet small" href={`/obra/${i.workId}`}>
                    {t('Ya la tienes', 'You have it')}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="stack" style={{ maxWidth: 560 }}>
          {q.error && (
            <p className="bad" role="alert">
              {q.error.message}
            </p>
          )}
          <form
            className="row"
            style={{ alignItems: 'end' }}
            onSubmit={e => {
              const u = formData(e).url
              setFile(null)
              setSp({ de: u })
            }}
          >
            <div className="grow">
              <Field label={t('Enlace que te pasaron', 'Link you were given')}>
                <input className="input" name="url" type="url" required defaultValue={url} />
              </Field>
            </div>
            <button className="btn">{t('Ver', 'View')}</button>
          </form>
          <Field label={t('O el archivo descargado', 'Or the downloaded file')}>
            <input
              className="input"
              type="file"
              accept=".json"
              onChange={async e => {
                const f = e.target.files?.[0]
                if (f)
                  try {
                    setFile(JSON.parse(await f.text()))
                  } catch {
                    toast(t('El archivo no es válido', 'The file is not valid'), undefined, true)
                  }
              }}
            />
          </Field>
        </div>
      )}
    </div>
  )
}

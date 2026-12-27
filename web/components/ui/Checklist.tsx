import { CheckCircle, Circle, X } from '@phosphor-icons/react'
import { Link } from 'wouter'
import { t } from '../../lib/i18n.ts'

export type Task = { title: string; text: string; href: string; done: boolean }
/** Tareas para empezar con algo. Se marcan con lo que ya pasó de verdad, no con un clic. */
export function Checklist({ title, tasks, close }: { title: string; tasks: Task[]; close: () => void }) {
  const done = tasks.filter(x => x.done).length
  return (
    <section className="panel checklist" aria-label={title}>
      <div className="row between">
        <h2>{title}</h2>
        <div className="row">
          <span className="muted small num">{t(`${done} de ${tasks.length}`, `${done} of ${tasks.length}`)}</span>
          <button className="btn quiet icon" aria-label={t(`Quitar ${title}`, `Dismiss ${title}`)} onClick={close}>
            <X size={18} />
          </button>
        </div>
      </div>
      <ul>
        {tasks.map(x => (
          <li key={x.title}>
            {x.done ? (
              <CheckCircle size={24} weight="fill" className="ok" aria-label={t('Hecho', 'Done')} />
            ) : (
              <Circle size={24} aria-label={t('Por hacer', 'To do')} />
            )}
            <div>
              {x.done ? <span className="soft">{x.title}</span> : <Link href={x.href}>{x.title}</Link>}
              {!x.done && <p className="soft small">{x.text}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

import { useState } from 'react'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

type Sample = {
  key: string
  name: string
  title: string
  art: string
  start: number
  step: number
  total: number
  where: (n: number) => string
  action: (n: number) => string
  keeps: string[]
}
const samples = (): Sample[] => [
  {
    key: 'tv',
    name: t('Series', 'Shows'),
    title: 'Les Vampires',
    art: 'vampires',
    start: 6,
    step: 1,
    total: 10,
    where: n => t(`Voy en el episodio ${n}`, `On episode ${n}`),
    action: n => t(`Ya vi el episodio ${n + 1}`, `Watched episode ${n + 1}`),
    keeps: [
      t('Temporada y episodio', 'Season and episode'),
      t('Calificación de cada episodio', 'A rating for each episode'),
      t('Dónde y con quién la viste', 'Where and with whom you watched'),
      t('Cuándo sale el siguiente', 'When the next one airs'),
    ],
  },
  {
    key: 'book',
    name: t('Libros', 'Books'),
    title: t('Drácula', 'Dracula'),
    art: 'dracula',
    start: 132,
    step: 24,
    total: 390,
    where: n => t(`Voy en la página ${n}`, `On page ${n}`),
    action: () => t('Leí 24 páginas más', 'Read 24 more pages'),
    keeps: [
      t('Página o porcentaje de avance', 'Page and percent read'),
      t('Papel, Kindle o el lector que uses', 'Paper, Kindle or any reader'),
      t('Notas de lo que te gustó', 'Notes on what you liked'),
      t('Tiempo estimado de lectura', 'Estimated reading time'),
    ],
  },
  {
    key: 'manga',
    name: 'Manga',
    title: 'Hokusai Manga',
    art: 'hokusai',
    start: 7,
    step: 1,
    total: 15,
    where: n => t(`Voy en el tomo ${n}`, `On volume ${n}`),
    action: n => t(`Ya leí el tomo ${n + 1}`, `Read volume ${n + 1}`),
    keeps: [
      t('Capítulo o tomo', 'Chapter or volume'),
      t('El enlace exacto para seguir', 'The exact link to carry on'),
      t('Títulos en otros idiomas', 'Titles in other languages'),
      t('Capítulos sueltos o por rango', 'Single chapters or a range'),
    ],
  },
  {
    key: 'movie',
    name: t('Películas', 'Movies'),
    title: t('El mundo perdido', 'The Lost World'),
    art: 'mundo',
    start: 0,
    step: 1,
    total: 1,
    where: n => (n ? t('Vista hoy', 'Watched today') : t('Sin ver', 'Not watched')),
    action: () => t('Ya la vi', 'Watched it'),
    keeps: [
      t('Cada vez que la viste', 'Every time you watched it'),
      t('Cine, plataforma o disco', 'Theater, service or disc'),
      t('Con quién fuiste', 'Who you went with'),
      t('Tu calificación de ese día', 'Your rating that day'),
    ],
  },
  {
    key: 'game',
    name: t('Juegos', 'Games'),
    title: t('Ajedrez', 'Chess'),
    art: 'ajedrez',
    start: 6.5,
    step: 0.5,
    total: Infinity,
    where: n => t(`Llevo ${nf(n, 1)} horas`, `${nf(n, 1)} hours in`),
    action: () => t('Jugué media hora', 'Played half an hour'),
    keeps: [
      t('Sesiones con su duración', 'Sessions with their length'),
      t('Consola o computadora', 'Console or computer'),
      t('En curso, en pausa o abandonado', 'Playing, paused or dropped'),
      t('Por qué lo dejaste', 'Why you dropped it'),
    ],
  },
]

/** Demostración que se toca: el mismo gesto que se usa todos los días en Inicio. */
export function TryIt() {
  const all = samples()
  const [key, setKey] = useState('tv')
  const [progress, setProgress] = useState<Record<string, number>>({})
  const s = all.find(x => x.key === key)!
  const n = progress[key] ?? s.start
  const done = n >= s.total
  const percent = Number.isFinite(s.total) ? Math.max(4, (n / s.total) * 100) : 50
  const move = (value: number) => setProgress(p => ({ ...p, [key]: Math.min(s.total, value) }))
  return (
    <div className="try">
      <div className="kinds" role="group" aria-label={t('Tipo de obra', 'Type of work')}>
        {all.map(x => (
          <button key={x.key} aria-pressed={x.key === key} onClick={() => setKey(x.key)}>
            {x.name}
          </button>
        ))}
      </div>
      <figure key={key}>
        <img src={`/landing/art/${s.art}.jpg`} alt={s.title} width={400} height={600} loading="lazy" />
        <i style={{ transform: `translateY(${percent - 100}%)` }} />
      </figure>
      <div className="now">
        <h3>{s.title}</h3>
        <p className="where num" aria-live="polite">
          {s.where(n)}
        </p>
        <div className="row wrap">
          <button className="btn main-action big" disabled={done} onClick={() => move(n + s.step)}>
            {done ? t('Terminado', 'Finished') : s.action(n)}
          </button>
          {n !== s.start && (
            <button className="btn quiet big" onClick={() => move(n - s.step)}>
              {t('Deshacer', 'Undo')}
            </button>
          )}
        </div>
      </div>
      <div className="keeps">
        <h3>{t('También guarda', 'It also keeps')}</h3>
        <ul>
          {s.keeps.map(k => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

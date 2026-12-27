import { t } from '../../lib/i18n.ts'
import { Shot } from './Shot.tsx'

const SAGA = ['tesoro', 'mundo', 'nemo']

/** Lo que suele romper a otros registros: temporadas, repeticiones, sagas y versiones. */
export const Cases = ({ mode }: { mode: 'dark' | 'light' }) => (
  <div className="cases">
    <article className="wide">
      <h3>{t('Varias temporadas, una sola obra', 'Many seasons, one title')}</h3>
      <p>
        {t(
          'Marca un episodio, una temporada completa o todo lo que ya habías visto antes de llegar aquí.',
          'Tick one episode, a full season or everything you had watched before you got here.',
        )}
      </p>
      <Shot
        name="temporada"
        mode={mode}
        width={540}
        height={480}
        alt={t(
          'Lista de episodios de una temporada con seis de diez vistos',
          'Episode list of a season with six of ten watched',
        )}
      />
    </article>
    <article className="tint">
      <h3>{t('La ves otra vez', 'You watch it again')}</h3>
      <p>
        {t(
          'Empieza una vuelta nueva. La primera se queda con sus fechas y sus calificaciones.',
          'Start a new run. The first one keeps its dates and ratings.',
        )}
      </p>
    </article>
    <article className="covers">
      <h3>{t('Es parte de una saga', 'It is part of a saga')}</h3>
      <p>
        {t(
          'Secuelas y precuelas se enlazan solas cuando la fuente las conoce. También armas tus propias sagas.',
          'Sequels and prequels link themselves when the source knows them. You can also build your own sagas.',
        )}
      </p>
      <div aria-hidden>
        {SAGA.map(a => (
          <img key={a} src={`/landing/art/${a}.jpg`} alt="" width={400} height={600} loading="lazy" />
        ))}
      </div>
    </article>
    <article>
      <h3>{t('No es la misma versión', 'It is not the same version')}</h3>
      <p>
        {t(
          'Extendida, doblada u otra edición: ponle una etiqueta y filtra tu biblioteca con ella.',
          'Extended, dubbed or another edition: tag it and filter your library with that tag.',
        )}
      </p>
    </article>
    <article>
      <h3>{t('No aparece en ningún catálogo', 'No catalog has it')}</h3>
      <p>
        {t(
          'Agrégala a mano, o crea un tipo nuevo para obras de teatro, conciertos o lo que registres.',
          'Add it by hand, or create a new type for plays, concerts or whatever you log.',
        )}
      </p>
    </article>
  </div>
)

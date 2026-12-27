import { Link } from 'wouter'
import { PlugsConnected, PuzzlePiece, UploadSimple } from '@phosphor-icons/react'
import { Heatmap } from '../components/Heatmap.tsx'
import { SiteFooter } from '../components/SiteFooter.tsx'
import { SiteHeader } from '../components/SiteHeader.tsx'
import { CoverWall } from '../components/landing/CoverWall.tsx'
import { TryIt } from '../components/landing/TryIt.tsx'
import { today } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { usePrefs } from '../lib/prefs.ts'

const isDark = (theme: string) =>
  theme === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark'
// Un año de ejemplo, siempre igual: más actividad en fines de semana y dos temporadas intensas.
const SAMPLE = Array.from({ length: 365 }, (_, i) => {
  const day = new Date(Date.parse(today()) - i * 864e5)
  const noise = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
  const wave = 0.55 + 0.45 * Math.sin(i / 26)
  const weekend = [0, 6].includes(day.getUTCDay()) ? 1.5 : 1
  return { day: day.toISOString().slice(0, 10), minutes: noise < 0.22 ? 0 : Math.round(noise * wave * weekend * 170) }
})

export default function Landing({ setup }: { setup: boolean }) {
  const { theme } = usePrefs()
  const mode = isDark(theme) ? 'dark' : 'light'
  const enter = setup ? t('Crear cuenta', 'Create account') : t('Entrar', 'Sign in')
  const faq = [
    [
      t('¿Dónde se guardan mis datos?', 'Where is my data stored?'),
      t(
        'En el equipo donde instales Voyen, en un solo archivo. Se respalda cada día y puedes descargarlo completo en JSON o CSV.',
        'On the machine where you install Voyen, in a single file. It is backed up daily and you can download everything as JSON or CSV.',
      ),
    ],
    [
      t('¿Funciona en el teléfono?', 'Does it work on a phone?'),
      t(
        'Sí. Se instala desde el navegador como una app y te deja consultar tu biblioteca sin conexión. Para instalarla fuera de tu equipo necesitas HTTPS.',
        'Yes. It installs from the browser like an app and lets you check your library offline. To install it from another device you need HTTPS.',
      ),
    ],
    [
      t('¿La extensión ve todo lo que hago?', 'Does the extension see everything I do?'),
      t(
        'No. Solo se activa en los sitios que autorices, uno por uno, y solo habla con tu Voyen.',
        'No. It only runs on sites you allow, one by one, and only talks to your Voyen.',
      ),
    ],
    [
      t('¿Puedo ver películas o leer desde aquí?', 'Can I watch or read from here?'),
      t(
        'No. Voyen lleva el registro y guarda el enlace para volver a donde estabas.',
        'No. Voyen keeps the log and saves the link back to where you were.',
      ),
    ],
  ]
  return (
    <div className="landing">
      {/* El listón de arriba dice en qué parte de la página vas. */}
      <div className="here" aria-hidden />
      <SiteHeader signedIn={false} setup={setup} />
      <main>
        <section className="hero">
          <div className="copy">
            <h1>{t('Sabe siempre en qué vas', 'Always know where you left off')}</h1>
            <p>
              {t(
                'Tus series, libros, manga, videos y juegos en un solo lugar, con el punto exacto donde los dejaste.',
                'Your shows, books, manga, videos and games in one place, with the exact spot where you stopped.',
              )}
            </p>
            <div className="row wrap">
              <Link className="btn main-action big" href="/entrar">
                {enter}
              </Link>
              <a className="btn big" href="#pruebalo">
                {t('Pruébalo', 'Try it')}
              </a>
            </div>
          </div>
          <CoverWall />
        </section>

        <section id="pruebalo">
          <h2>{t('Un toque y queda anotado', 'One tap and it is logged')}</h2>
          <TryIt />
        </section>

        <section className="screen">
          <h2>{t('Abres, ves en qué ibas y sigues', 'Open it, see where you were, carry on')}</h2>
          <img
            src={`/landing/inicio-${mode}.jpg`}
            alt={t('Inicio de Voyen con varias obras en curso', 'Voyen home with several titles in progress')}
            width={1280}
            height={800}
            loading="lazy"
          />
        </section>

        <section className="auto" id="como">
          <div>
            <h2>{t('Se anota casi solo', 'It nearly logs itself')}</h2>
            <dl>
              <div>
                <dt>
                  <PuzzlePiece size={24} aria-hidden />
                  {t('Mientras navegas', 'While you browse')}
                </dt>
                <dd>
                  {t(
                    'La extensión reconoce el capítulo o video y lo registra cuando lo terminas.',
                    'The extension recognizes the chapter or video and logs it when you finish.',
                  )}
                </dd>
              </div>
              <div>
                <dt>
                  <PlugsConnected size={24} aria-hidden />
                  {t('Desde tu servidor', 'From your server')}
                </dt>
                <dd>
                  {t(
                    'Plex y Jellyfin avisan a Voyen cuando acabas de ver algo.',
                    'Plex and Jellyfin tell Voyen when you finish something.',
                  )}
                </dd>
              </div>
              <div>
                <dt>
                  <UploadSimple size={24} aria-hidden />
                  {t('Con lo que ya viste', 'With what you already watched')}
                </dt>
                <dd>
                  {t(
                    'Importa tu historial de Netflix, YouTube, Letterboxd, Goodreads y MyAnimeList.',
                    'Import your history from Netflix, YouTube, Letterboxd, Goodreads and MyAnimeList.',
                  )}
                </dd>
              </div>
            </dl>
          </div>
          <img
            src={`/landing/movil-${mode}.jpg`}
            alt={t('Voyen en el teléfono', 'Voyen on a phone')}
            width={390}
            height={760}
            loading="lazy"
          />
        </section>

        <section className="year">
          <h2>{t('Un año tuyo, día por día', 'A year of yours, day by day')}</h2>
          <p>
            {t(
              'Cuánto viste, dónde, con quién y cuánto te cuesta cada hora de tus suscripciones. Este es un año de ejemplo.',
              'How much you watched, where, with whom, and what each hour of your subscriptions costs. This is a sample year.',
            )}
          </p>
          <Heatmap s={{ year: null, days: SAMPLE }} />
        </section>

        <section className="faq" id="preguntas">
          <h2>{t('Preguntas', 'Questions')}</h2>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="close">
          <div>
            <h2>{t('¿En qué vas?', 'Where are you?')}</h2>
            <Link className="btn big" href="/entrar">
              {enter}
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter signedIn={false} setup={setup} />
    </div>
  )
}

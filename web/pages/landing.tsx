import { Link } from 'wouter'
import { BellRinging, PlugsConnected, PuzzlePiece, UploadSimple } from '@phosphor-icons/react'
import { Code } from '../components/Code.tsx'
import { Heatmap } from '../components/Heatmap.tsx'
import { SiteFooter } from '../components/SiteFooter.tsx'
import { SiteHeader } from '../components/SiteHeader.tsx'
import { Cases } from '../components/landing/Cases.tsx'
import { CoverWall } from '../components/landing/CoverWall.tsx'
import { Shot } from '../components/landing/Shot.tsx'
import { Tour } from '../components/landing/Tour.tsx'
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

// Los que Voyen sabe abrir en la obra exacta o en su buscador.
const SERVICES = [
  'Netflix',
  'Prime Video',
  'Disney+',
  'HBO Max',
  'Apple TV',
  'Crunchyroll',
  'YouTube',
  'MUBI',
  'ViX',
  'Paramount+',
  'Hulu',
  'Peacock',
  'Steam',
  'GOG',
  'Epic Games',
  'PlayStation',
  'Nintendo',
]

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
    [
      t('¿Necesito claves de otros servicios?', 'Do I need keys from other services?'),
      t(
        'No para empezar. Con una clave gratuita de TMDB obtienes más títulos en español y dónde ver cada cosa; se pone en Ajustes.',
        'Not to get started. A free TMDB key adds localized titles and where to watch each one; you set it in Settings.',
      ),
    ],
    [
      t('¿Y si dejo de usarlo?', 'What if I stop using it?'),
      t(
        'Descargas todo desde Ajustes y te lo llevas. El archivo se puede abrir sin Voyen.',
        'Download everything from Settings and take it with you. The file opens without Voyen.',
      ),
    ],
    [
      t('¿Cuánto cuesta?', 'How much does it cost?'),
      t(
        'Nada. Lo instalas en un equipo tuyo y no hay planes de pago.',
        'Nothing. You install it on your own machine and there are no paid plans.',
      ),
    ],
  ]
  const says = [
    [
      t('Anota que terminé el episodio 6 de Les Vampires', 'Log that I finished episode 6 of Les Vampires'),
      t(
        'Lo registra con fecha de hoy. Si no te convence, lo deshaces.',
        'It logs it with today’s date. If it is wrong, you undo it.',
      ),
    ],
    [
      t('¿Qué dejé a medias este verano?', 'What did I leave halfway this summer?'),
      t('Busca en tu historial y en tus obras en curso.', 'It searches your history and what you have in progress.'),
    ],
    [
      t('Tengo dos horas, ¿qué sigo?', 'I have two hours, what should I continue?'),
      t(
        'Elige entre lo tuyo, con el punto exacto donde vas.',
        'It picks from your own list, knowing exactly where you are.',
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

        <section className="walk" id="recorrido">
          <h2>{t('Abres, ves en qué ibas y sigues', 'Open it, see where you were, carry on')}</h2>
          <Tour mode={mode} />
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
                    'Importa tu historial de Netflix, YouTube, Letterboxd, Goodreads y MyAnimeList. Revisas todo antes de guardarlo.',
                    'Import your history from Netflix, YouTube, Letterboxd, Goodreads and MyAnimeList. You review it all before saving.',
                  )}
                </dd>
              </div>
              <div>
                <dt>
                  <BellRinging size={24} aria-hidden />
                  {t('Y te avisa', 'And it tells you')}
                </dt>
                <dd>
                  {t(
                    'Los estrenos de lo que sigues llegan a tu calendario, o cada mañana por ntfy, Discord o Gotify.',
                    'New episodes of what you follow reach your calendar, or arrive each morning through ntfy, Discord or Gotify.',
                  )}
                </dd>
              </div>
            </dl>
          </div>
          <Shot name="movil" mode={mode} width={390} height={760} alt={t('Voyen en el teléfono', 'Voyen on a phone')} />
        </section>

        <section id="casos">
          <h2>{t('Lo complicado también cabe', 'The messy cases fit too')}</h2>
          <Cases mode={mode} />
        </section>

        <section className="open">
          <h2>{t('Un botón y sigues donde la ves', 'One button and you are back where you watch')}</h2>
          <p>
            {t(
              'Voyen recuerda la página exacta donde ibas. Si no la tiene, abre la obra en tu servicio o la busca ahí.',
              'Voyen remembers the exact page you were on. Without one, it opens the title in your service or searches for it there.',
            )}
          </p>
          <ul>
            {SERVICES.map(s => (
              <li key={s}>{s}</li>
            ))}
          </ul>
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

        <section className="ai" id="asistente">
          <div>
            <h2>{t('Pregúntale a tu asistente de IA', 'Ask your AI assistant')}</h2>
            <p>
              {t(
                'Conecta Claude Code u otro asistente compatible con MCP. Es opcional y viene apagado.',
                'Connect Claude Code or another MCP assistant. It is optional and off by default.',
              )}
            </p>
            <p>
              {t(
                'Tú decides si solo lee o también anota. Nunca borra tu historial ni ve tus claves, y cada cambio suyo queda a la vista para deshacerlo.',
                'You decide whether it only reads or also logs. It never deletes your history or sees your keys, and each change it makes is listed so you can undo it.',
              )}
            </p>
          </div>
          <dl>
            {says.map(([q, a]) => (
              <div key={q}>
                <dt>{q}</dt>
                <dd>{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="own" id="instalar">
          <h2>{t('Tu historial vive en tu casa', 'Your history lives at home')}</h2>
          <div className="facts">
            <p>
              <strong>{t('Un archivo', 'One file')}</strong>
              {t(
                'Todo queda en un solo archivo, con copia diaria. Lo descargas completo en JSON o CSV cuando quieras.',
                'Everything sits in a single file, with a daily copy. Download it all as JSON or CSV whenever you want.',
              )}
            </p>
            <p>
              <strong>{t('Cero rastreo', 'No tracking')}</strong>
              {t(
                'Sin anuncios, sin analítica y sin cuenta con terceros. A los catálogos solo les pregunta por títulos.',
                'No ads, no analytics and no third-party account. It only asks the catalogs about titles.',
              )}
            </p>
            <p>
              <strong>{t('Código abierto', 'Open source')}</strong>
              {t(
                'Licencia AGPL 3.0: puedes leerlo, cambiarlo y compartirlo, y las mejoras siguen siendo de todos.',
                'AGPL 3.0 license: read it, change it and share it, and improvements stay available to everyone.',
              )}
            </p>
          </div>
          <div className="install">
            <div>
              <h3>{t('Instalar con Docker', 'Install with Docker')}</h3>
              <p>
                {t(
                  'Desde la carpeta del proyecto. Luego abre localhost:4747 y crea tu cuenta.',
                  'From the project folder. Then open localhost:4747 and create your account.',
                )}
              </p>
            </div>
            <Code>docker compose up -d</Code>
          </div>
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

import { useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { External } from '../components/ui/External.tsx'
import { SiteFooter } from '../components/layout/SiteFooter.tsx'
import { SiteHeader } from '../components/layout/SiteHeader.tsx'
import { api } from '../lib/api.ts'
import { dateOf } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { useHosted } from '../lib/session.ts'
import { usePrefs } from '../lib/prefs.ts'

const UPDATED = '2026-12-27'
type Block = [title: string, ...paragraphs: ReactNode[]]

const privacy = (hosted: boolean): Block[] => [
  [
    t('Quién es responsable', 'Who is responsible'),
    hosted
      ? t(
          'Voyen es un programa libre. Esta copia la opera alguien que ofrece cuentas a otras personas y es responsable de los datos que guarda. Pídele sus datos de contacto antes de registrar algo que no confiarías a un tercero. El proyecto Voyen no recibe tus datos ni puede verlos.',
          'Voyen is free software. This copy is run by someone who offers accounts to others and is responsible for the data it stores. Ask them for their contact details before logging anything you would not trust to a third party. The Voyen project does not receive your data and cannot see it.',
        )
      : t(
          'Voyen es un programa que cada persona instala en su propio equipo. Quien opera esta instalación decide sobre los datos que hay en ella. El proyecto Voyen no los recibe ni puede verlos.',
          'Voyen is software that each person installs on their own machine. Whoever runs this installation is in charge of the data in it. The Voyen project does not receive it and cannot see it.',
        ),
  ],
  [
    t('Qué se guarda', 'What is stored'),
    t(
      'Tu usuario, tu contraseña cifrada de forma irreversible, tus ajustes y lo que registras: obras, fechas, avance, calificaciones, notas, plataforma, dispositivo y compañía. También copias de las portadas.',
      'Your username, an irreversible hash of your password, your settings and what you log: titles, dates, progress, ratings, notes, platform, device and company. Also copies of the covers.',
    ),
    hosted
      ? t(
          'Tu cuenta tiene su propio archivo, separado de las demás, con copias de los últimos tres días. No está cifrado: quien opera el servidor puede abrirlo.',
          'Your account has its own file, separate from the others, with copies of the last three days. It is not encrypted: whoever runs the server can open it.',
        )
      : t(
          'Todo queda en la carpeta de datos de esta instalación, junto con siete respaldos diarios.',
          'Everything stays in the data folder of this installation, with seven daily backups.',
        ),
  ],
  [
    t('Perfiles en una misma instalación', 'Profiles in one installation'),
    t(
      'Cada perfil tiene su propio registro y los demás no lo ven desde la app. Si lo activas, tus pendientes se usan para elegir qué ver en grupo. Otra persona de la casa puede anotar en tu diario lo que vieron juntos; eso se apaga en Ajustes.',
      'Each profile has its own log, and others cannot see it from the app. If you turn it on, your list is used to choose what to watch together. Someone else at home can log in your diary what you watched together; you can turn that off in Settings.',
    ),
    t(
      'El PIN evita entrar por error a otro perfil, no sustituye a una contraseña. Quien administra el equipo puede abrir el archivo de datos.',
      'The PIN prevents opening another profile by mistake; it does not replace a password. Whoever manages the machine can open the data file.',
    ),
  ],
  [
    t('Lo que compartes por enlace', 'What you share by link'),
    t(
      'Nada es público hasta que creas un enlace o enciendes tu página. Quien lo tenga ve el título, la portada, la nota que escribas para ese enlace y, si lo permites, tu nombre y calificaciones. Los enlaces de tu año muestran totales. Nunca incluyen notas privadas, con quién lo viste, dispositivo ni horas.',
      'Nothing is public until you create a link or turn your page on. Anyone who has it sees the title, the cover, the message you write for that link and, if you allow it, your name and ratings. Links to your year show totals. They never include private notes, company, device or times.',
    ),
    t(
      'Se pide a los buscadores que no los muestren, y los puedes apagar en Ajustes. Lo que alguien ya copió o descargó no se puede recuperar.',
      'Search engines are asked not to list them, and you can turn them off in Settings. What someone already copied or downloaded cannot be recalled.',
    ),
  ],
  [
    t('Tu página pública y la gente que sigues', 'Your public page and the people you follow'),
    t(
      'Tu página nace apagada. Al encenderla, cualquiera con la dirección ve los apartados que elegiste, sin necesidad de cuenta. Otros Voyen pueden guardar una copia para seguirte, y la borran en su siguiente lectura si la apagas. Las notas privadas, las horas, el dispositivo, la compañía y lo que ocultes nunca salen.',
      'Your page starts off. When you turn it on, anyone with the address sees the sections you chose, with no account needed. Other Voyens can keep a copy to follow you, and delete it on their next read if you turn it off. Private notes, times, device, company and anything you hide never appear.',
    ),
    t(
      'Para seguir a alguien, Voyen lee su página cada hora. Ese servidor ve la dirección IP del tuyo, pero no quién eres.',
      'To follow someone, Voyen reads their page every hour. That server sees the IP address of yours, but not who you are.',
    ),
  ],
  [
    t('Cookies y almacenamiento del navegador', 'Cookies and browser storage'),
    t(
      'Hay una sola cookie, voyen_session, necesaria para mantener tu sesión. El navegador guarda además tu tema, tu idioma y una copia de tu biblioteca para consultarla sin conexión, que se borra al cerrar sesión.',
      'There is a single cookie, voyen_session, needed to keep you signed in. The browser also keeps your theme, your language and a copy of your library for offline use, which is deleted when you sign out.',
    ),
    t('No hay publicidad, analítica ni rastreadores.', 'There are no ads, analytics or trackers.'),
  ],
  [
    t('Qué sale de tu equipo', 'What leaves your machine'),
    t(
      'Cuando buscas o actualizas una obra, Voyen envía el texto buscado o el identificador de la obra a las fuentes de la página de créditos. No envía tu usuario ni tu historial.',
      'When you search or refresh a title, Voyen sends the search text or the title identifier to the sources on the credits page. It does not send your username or your history.',
    ),
    t(
      'En los resultados de búsqueda y al revisar un enlace recibido, tu navegador carga las portadas directamente desde su origen, que ve tu dirección IP. Las portadas de tu biblioteca se sirven desde tu instalación.',
      'In search results and when reviewing a received link, your browser loads covers directly from their origin, which can see your IP address. Covers in your library are served from your installation.',
    ),
  ],
  [
    t('Música y servidores conectados', 'Music and connected servers'),
    t(
      'Es opcional. Si conectas ListenBrainz, Last.fm, Steam o Stremio, Voyen les pide tu historial con tu usuario de ese servicio. Si conectas Audiobookshelf, Komga, Kodi o GPodder, lee tu avance con la clave que le diste. Solo lee, no les envía nada de tu registro. La excepción es Jellyfin: si lo conectas para eso, le dice qué películas y episodios ya viste.',
      'This is optional. If you connect ListenBrainz, Last.fm, Steam or Stremio, Voyen asks them for your history with your username there. If you connect Audiobookshelf, Komga, Kodi or GPodder, it reads your progress with the key you gave it. It only reads and sends them nothing from your log. The exception is Jellyfin: if you connect it for that, it is told which movies and episodes you have watched.',
    ),
    t(
      'Para encontrar portadas de discos, envía el nombre del disco y del artista a MusicBrainz. Las claves se guardan en esta instalación, no se vuelven a mostrar y no se incluyen al descargar tus datos.',
      'To find album covers, it sends the album and artist name to MusicBrainz. Keys are stored in this installation, are never shown again and are left out when you download your data.',
    ),
  ],
  [
    t('Calendario, avisos y enlaces', 'Calendar, notices and links'),
    t(
      'Si activas los avisos, Voyen envía cada mañana los títulos que se estrenan al servicio que elijas. El calendario se lee con una dirección secreta que puedes cambiar o desactivar.',
      'If you turn on notices, Voyen sends the titles released each morning to the service you choose. The calendar is read through a secret address you can change or turn off.',
    ),
    t(
      'Los botones para abrir una obra llevan a sitios de terceros, con sus propias condiciones. Voyen no recibe comisión.',
      'Buttons that open a title lead to third-party sites with their own terms. Voyen earns no commission.',
    ),
  ],
  [
    t('Asistentes de IA', 'AI assistants'),
    t(
      'Es opcional y viene apagado. Si conectas uno, lo que consulta de tu biblioteca e historial, incluidas tus notas, se envía al proveedor de ese asistente y queda sujeto a sus condiciones. No puede ver tu contraseña, tus claves ni tus ajustes, y puedes revocar su acceso.',
      'This is optional and off by default. If you connect one, what it reads from your library and history, including your notes, is sent to that assistant\u2019s provider under its own terms. It cannot see your password, keys or settings, and you can revoke its access.',
    ),
  ],
  [
    t('La extensión', 'The extension'),
    t(
      'Lee el título, el avance, la lista de episodios con sus direcciones y la dirección de la página solo cuando la abres o en los sitios que autorizas, y los envía solo a tu Voyen. Puedes retirar el permiso en cualquier momento.',
      'It reads the title, progress, episode list with its addresses and the page address only when you open it or on sites you allow, and sends them only to your Voyen. You can withdraw permission at any time.',
    ),
  ],
  [
    t('Tus opciones', 'Your options'),
    hosted
      ? t(
          'En Ajustes puedes descargar todo, corregirlo, revocar accesos y cerrar la cuenta. Al cerrarla se borran en ese momento tus datos y sus copias en este servidor. Solo se conserva apartado el nombre, para que nadie más lo use.',
          'In Settings you can download everything, correct it, revoke access and close the account. Closing it immediately deletes your data and its copies on this server. Only the name is kept reserved, so nobody else can use it.',
        )
      : t(
          'En Ajustes puedes descargar todo, corregirlo y revocar accesos. Para borrarlo por completo, elimina la carpeta de datos y sus respaldos.',
          'In Settings you can download everything, correct it and revoke access. To erase it completely, delete the data folder and its backups.',
        ),
  ],
]
const terms = (): Block[] => [
  [
    t('Qué es Voyen', 'What Voyen is'),
    t(
      'Un registro personal de entretenimiento. No aloja, transmite ni descarga películas, libros, música ni ningún otro contenido.',
      'A personal entertainment log. It does not host, stream or download movies, books, music or any other content.',
    ),
  ],
  [
    t('Tu cuenta', 'Your account'),
    t(
      'Cuida tu contraseña y los accesos que crees. Quien tenga un acceso puede consultar y registrar en tu nombre hasta que lo revoques.',
      'Keep your password and the access tokens you create safe. Anyone with a token can read and log on your behalf until you revoke it.',
    ),
  ],
  [
    t('Tu contenido', 'Your content'),
    t(
      'Lo que registras es tuyo. Voyen no adquiere ningún derecho sobre ello.',
      'What you log is yours. Voyen acquires no rights over it.',
    ),
  ],
  [
    t('Fuentes externas', 'External sources'),
    t(
      'Los datos de las obras vienen de terceros, con sus propias condiciones, y pueden tener errores o dejar de estar disponibles. Algunas fuentes solo permiten uso no comercial.',
      'Title data comes from third parties with their own terms, and it may contain errors or stop being available. Some sources only allow non-commercial use.',
    ),
  ],
  [
    t('Uso correcto', 'Fair use'),
    t(
      'Respeta la ley y las condiciones de los sitios donde uses la extensión. No uses Voyen para saturar las fuentes externas.',
      'Follow the law and the terms of the sites where you use the extension. Do not use Voyen to overload external sources.',
    ),
  ],
  [
    t('Garantía y responsabilidad', 'Warranty and liability'),
    t(
      'Voyen se ofrece tal como está, sin garantías. En la medida que permita la ley, sus autores no responden por pérdida de datos ni por daños derivados de su uso. Conserva tus propios respaldos.',
      'Voyen is provided as is, without warranties. To the extent allowed by law, its authors are not liable for data loss or damages arising from its use. Keep your own backups.',
    ),
  ],
  [
    t('Licencia', 'License'),
    t(
      'El código de Voyen es libre, bajo la GNU Affero General Public License, versión 3. Puedes usarlo, estudiarlo, modificarlo y compartirlo. Quien ofrezca una versión modificada por internet debe entregar su código a quienes la usan.',
      'The Voyen code is free software under the GNU Affero General Public License, version 3. You may use, study, modify and share it. Anyone offering a modified version over the internet must give its source to those who use it.',
    ),
    t(
      'La licencia cubre el código, no el nombre ni el logotipo.',
      'The license covers the code, not the name or logo.',
    ),
  ],
]
const COMMONS: [string, string][] = [
  ['Das Cabinet des Dr. Caligari, 1920', 'Das Cabinet des Dr. Caligari.JPG'],
  ['The Thief of Bagdad, 1924', 'The Thief of Bagdad (1924) - film poster.jpg'],
  ['The Phantom of the Opera, 1925', 'Phantom of the opera 1925 poster.jpg'],
  ['The Lost World, 1925', 'The Lost World (1925) - film poster.jpg'],
  ['Sherlock Jr., 1924', 'Sherlock jr poster.jpg'],
  ['The Kid, 1921', 'The Kid (1921) poster.jpg'],
  ['Dracula, 1897', 'Dracula-First-Edition-1897.jpg'],
  ['The Wonderful Wizard of Oz, 1900', 'The Wonderful Wizard of Oz, 006.png'],
  ['Les Vampires, 1916', 'Les Vampires - Les yeux qui fascinent.jpg'],
  ['El ingenioso hidalgo don Quijote de la Mancha, 1605', 'Title page first edition Don Quijote.jpg'],
  ['Hokusai Manga', 'Hokusai Manga 02.jpg'],
  ['Little Nemo in Slumberland, 1905', 'Little Nemo in Slumberland (1905-10-22).jpeg'],
  ['Treasure Island, 1911', "Treasure Island-Scribner's-1911.jpg"],
  ['The Chess Players, 1876', 'The Chess Players MET DT1506.jpg'],
]
const credits = (sources: { text: string; url: string }[]): Block[] => [
  [
    t('Datos de las obras', 'Title data'),
    <ul key="s">
      {sources.map(s => (
        <li key={s.url}>
          <External href={s.url}>{s.text}</External>
        </li>
      ))}
    </ul>,
  ],
  [
    t('Datos de música', 'Music data'),
    <p key="m">
      <External href="https://musicbrainz.org">MusicBrainz</External>,{' '}
      <External href="https://coverartarchive.org">Cover Art Archive</External>,{' '}
      <External href="https://listenbrainz.org">ListenBrainz</External> {t('y', 'and')}{' '}
      <External href="https://www.last.fm">Last.fm</External>.
    </p>,
  ],
  [
    t('Imágenes de la portada', 'Home page images'),
    t(
      'Obras en dominio público o CC0, tomadas de Wikimedia Commons. El dominio público puede variar según el país.',
      'Works in the public domain or CC0, from Wikimedia Commons. Public domain status may vary by country.',
    ),
    <ul key="i" className="two-cols">
      {COMMONS.map(([name, file]) => (
        <li key={file}>
          <External href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`}>{name}</External>
        </li>
      ))}
    </ul>,
  ],
  [
    t('Tipografía e íconos', 'Type and icons'),
    <p key="t">
      <External href="https://github.com/ateliertriay/bricolage">Bricolage Grotesque</External> {t('y', 'and')}{' '}
      <External href="https://github.com/erikdkennedy/figtree">Figtree</External>, SIL Open Font License 1.1.{' '}
      <External href="https://phosphoricons.com">Phosphor Icons</External>, MIT.
    </p>,
  ],
  [
    t('Software', 'Software'),
    t(
      'Hecho con React, Hono, TanStack Query, wouter y Zod, todos con licencia libre.',
      'Built with React, Hono, TanStack Query, wouter and Zod, all under open licenses.',
    ),
  ],
]

export default function Legal({ path, signedIn, setup }: { path: string; signedIn: boolean; setup: boolean }) {
  usePrefs()
  const hosted = useHosted()
  const sources = useQuery<{ text: string; url: string }[]>({
    queryKey: ['credits'],
    queryFn: () => api('/credits'),
    enabled: path === '/creditos',
    staleTime: Infinity,
  })
  const [title, blocks] =
    path === '/privacidad'
      ? [t('Privacidad', 'Privacy'), privacy(hosted)]
      : path === '/terminos'
        ? [t('Términos de uso', 'Terms of use'), terms()]
        : [t('Créditos y licencias', 'Credits and licenses'), credits(sources.data ?? [])]
  useEffect(() => {
    document.title = `${title} · Voyen`
    scrollTo(0, 0)
    return () => {
      document.title = 'Voyen'
    }
  }, [title])
  return (
    <div className="landing">
      <SiteHeader signedIn={signedIn} setup={setup} />
      <main className="legal">
        <h1>{title}</h1>
        <p className="muted">
          {t('Última actualización:', 'Last updated:')} {dateOf(UPDATED)}
        </p>
        {blocks.map(([heading, ...body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {body.map((b, i) => (typeof b === 'string' ? <p key={i}>{b}</p> : b))}
          </section>
        ))}
      </main>
      <SiteFooter signedIn={signedIn} setup={setup} />
    </div>
  )
}

import { DownloadSimple } from '@phosphor-icons/react'
import { Access } from './Access.tsx'
import { Code } from '../ui/Code.tsx'
import { t } from '../../lib/i18n.ts'

const Extension = () => (
  <section id="extension">
    <h2>{t('Extensión del navegador', 'Browser extension')}</h2>
    <p className="soft">
      {t(
        'Anota lo que ves y lees en la web. Funciona en Chrome, Edge y Brave, en computadora.',
        'Logs what you watch and read on the web. Works on Chrome, Edge and Brave, on a computer.',
      )}
    </p>
    <ol className="steps">
      <li>
        <p>{t('Descarga la extensión y descomprime el archivo.', 'Download the extension and unzip the file.')}</p>
        <a className="btn" href="/voyen-extension.zip" download>
          <DownloadSimple size={20} aria-hidden />
          {t('Descargar extensión', 'Download extension')}
        </a>
      </li>
      <li>
        <p>
          {t(
            'Abre esta dirección en el navegador y activa el modo de desarrollador.',
            'Open this address in the browser and turn on developer mode.',
          )}
        </p>
        <Code label={t('Dirección de extensiones', 'Extensions address')}>chrome://extensions</Code>
      </li>
      <li>
        <p>
          {t(
            'Pulsa "Cargar descomprimida" y elige la carpeta voyen-extension. No la borres después: el navegador la lee de ahí.',
            'Press "Load unpacked" and pick the voyen-extension folder. Do not delete it afterwards: the browser reads it from there.',
          )}
        </p>
      </li>
      <li>
        <p>
          {t(
            'Crea un acceso aquí abajo. Abre la extensión y pega el acceso y esta dirección.',
            'Create an access below. Open the extension and paste the access and this address.',
          )}
        </p>
        <Code label={t('Dirección de Voyen', 'Voyen address')}>{location.origin}</Code>
      </li>
    </ol>
  </section>
)
export const ConnectionsSection = () => (
  <>
    <Extension />
    <section id="conexiones">
      <h2>{t('Accesos', 'Access')}</h2>
      <p className="soft">
        {t(
          'Un acceso para la extensión del navegador, Plex, Jellyfin o tus propios programas.',
          'Access for the browser extension, Plex, Jellyfin or your own programs.',
        )}
      </p>
      <Access
        placeholder={t('Extensión de Chrome', 'Chrome extension')}
        show={k => (
          <>
            <Code label={t('Extensión y API', 'Extension and API')}>{k}</Code>
            <Code label="Jellyfin (plugin Webhook, Playback Stop, Send All Properties)">
              {`${location.origin}/api/hooks/jellyfin?token=${k}`}
            </Code>
            <Code label="Plex (Plex Pass)">{`${location.origin}/api/hooks/plex?token=${k}`}</Code>
          </>
        )}
      />
    </section>
  </>
)

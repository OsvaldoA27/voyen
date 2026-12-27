import { Access } from './Access.tsx'
import { Code } from './Code.tsx'
import { t } from '../lib/i18n.ts'

export const ConnectionsSection = () => (
  <section id="conexiones">
    <h2>{t('Extensión y programas', 'Extension and programs')}</h2>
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
)

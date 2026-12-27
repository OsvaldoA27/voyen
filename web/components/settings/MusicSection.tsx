import { Code } from '../ui/Code.tsx'
import { LinksSection } from './LinksSection.tsx'
import { t } from '../../lib/i18n.ts'

export const MusicSection = () => (
  <section id="musica">
    <h2>{t('Música', 'Music')}</h2>
    <div className="stack">
      <div>
        <h3>{t('Desde tu reproductor', 'From your player')}</h3>
        <p className="soft">
          {t(
            'Voyen entiende a las apps que envían a ListenBrainz. En el navegador, Web Scrobbler cubre Spotify, YouTube Music, Apple Music, Deezer y Tidal. En Android, Pano Scrobbler. En la app, elige ListenBrainz, cambia la dirección por esta y usa como token un acceso creado en Accesos, en esta misma página.',
            'Voyen understands apps that send to ListenBrainz. In the browser, Web Scrobbler covers Spotify, YouTube Music, Apple Music, Deezer and Tidal. On Android, Pano Scrobbler. In the app, choose ListenBrainz, change the address to this one and use an access created on this same page as the token.',
          )}
        </p>
      </div>
      <Code label={t('Dirección para reproductores', 'Address for players')}>
        {`${location.origin}/api/listenbrainz/1/submit-listens`}
      </Code>
      <LinksSection
        kinds={['listenbrainz', 'lastfm']}
        title={t('Desde una cuenta', 'From an account')}
        about={t('Voyen la lee cada 15 minutos.', 'Voyen reads it every 15 minutes.')}
      />
    </div>
  </section>
)

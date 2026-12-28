# Voyen

El registro de todo lo que ves, lees, oyes y juegas. Sabe siempre en qué vas.

![Inicio de Voyen con una serie en curso](public/landing/inicio-dark.webp)

Voyen se instala en tu equipo, guarda todo en un solo archivo y no envía tu historial a nadie.

## Qué hace

- **Un solo lugar** para películas, series, anime, manga, cómics, libros, novelas, audiolibros, canales, videos, podcasts, juegos y música. También puedes crear tus propios tipos.
- **Un toque para avanzar.** Cada obra sabe qué sigue, y deshacer siempre está a la mano.
- **Temporadas, repeticiones y sagas.** Volver a ver algo abre una vuelta nueva sin borrar la anterior. Las secuelas se enlazan solas.
- **Abrir donde la ves.** Te lleva a la página donde ibas, a la obra en tu servicio o a su buscador.
- **Se anota casi solo** con la extensión del navegador, Plex, Jellyfin, Kodi, Stremio, Steam, Audiobookshelf, Komga y tu app de podcasts.
- **Tu música,** desde ListenBrainz, Last.fm o cualquier app que envíe a ListenBrainz: artistas, discos, canciones y tiempo.
- **Para toda la casa.** Un perfil por persona, con PIN, y "¿Qué vemos hoy?" para elegir lo que todos quieren ver.
- **Listas y enlaces.** Comparte una obra, una lista o tu año. Quien usa Voyen lo agrega al suyo.
- **Tu página pública,** si la enciendes: favoritas, reseñas, en qué vas y tus enlaces, en una sola dirección.
- **Sigue a otras personas** que usen Voyen, en cualquier servidor, y compara gustos.
- **Importa** de Netflix, YouTube, Spotify, Trakt, TV Time, Letterboxd, Goodreads, MyAnimeList, ListenBrainz y Jellyfin, o cualquier hoja CSV, con vista previa.
- **Ordena mucho a la vez:** cambia varias obras en un paso, con deshacer, y guarda tus filtros como vistas.
- **Números:** tiempo por día, tipo, género, época, plataforma y compañía, comparación con el año anterior, y costo por hora de cada suscripción.
- **Estrenos** en tu calendario o por ntfy, Discord y Gotify.
- **Asistente de IA** opcional por MCP, con permisos y cambios reversibles.
- Español e inglés, claro y oscuro, instalable en el teléfono.

## Empezar

```sh
git clone https://github.com/OsvaldoA27/voyen
cd voyen
```

Con Docker:

```sh
docker compose up -d
```

Sin Docker, con Node 22.18 o posterior:

```sh
npm ci
npm run build
npm start
```

Abre http://localhost:4747 y crea tu cuenta. La primera persona que entra administra la instalación, así que hazlo antes de abrirlo a tu red.

Para probarlo con datos de ejemplo (usuario `demo`, contraseña `demo-voyen-2026`):

```sh
npm run demo
DATA_DIR=data-demo npm start
```

## Configuración

Casi todo se cambia en **Ajustes**: clave de TMDB, avisos, calendario, proxy, contacto y accesos. Las variables son opcionales y, si existen, mandan sobre Ajustes.

| Variable                                           | Uso                                                        | Por defecto                        |
| -------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------- |
| `PORT`                                             | Puerto                                                     | `4747`                             |
| `HOST`                                             | Dirección donde escucha                                    | `127.0.0.1` (en Docker, `0.0.0.0`) |
| `DATA_DIR`                                         | Carpeta de datos                                           | `data`                             |
| `TMDB_KEY`, `CONTACT`, `SOURCE_URL`, `TRUST_PROXY` | Lo mismo que está en Ajustes                               |                                    |
| `PUBLIC_URL`                                       | Dirección con la que otros llegan. También está en Ajustes |                                    |
| `PUBLIC_PORT`                                      | Segundo puerto que solo enseña lo que compartes            | Apagado                            |
| `CLOUD_HOST`                                       | Enciende el modo nube para ese dominio                     | Apagado                            |

Para usarlo fuera de casa o instalarlo en el teléfono necesitas HTTPS: ver [Móvil y nube](docs/06-movil-y-nube.md). Para enseñar tu página pública sin exponer el resto, ver [Compartir](docs/07-compartir.md).

## Extensión del navegador

1. En Voyen, abre Ajustes, Conexiones y descarga la extensión. Descomprime el archivo.
2. En Chrome, Edge o Brave abre `chrome://extensions`, activa el modo de desarrollador, pulsa "Cargar descomprimida" y elige la carpeta.
3. Crea un acceso en esa misma página. Abre la extensión, pega la dirección de tu Voyen y el acceso, y marca "Y en todas las plataformas". También puedes autorizar sitio por sitio.

## Asistente de IA

En Ajustes, Asistente, crea un acceso que solo lea o que también anote. Ahí mismo aparece el comando para Claude Code y la configuración para otros clientes MCP que acepten cabeceras.

El asistente no puede borrar historial ni ver claves o ajustes. Cada cambio queda en una lista y se puede deshacer. Lo que lee se envía al proveedor de ese asistente.

## Respaldos

Voyen guarda una copia diaria en `DATA_DIR/backups` y conserva siete. Están en el mismo disco: copia esa carpeta a otro lugar. Desde Ajustes puedes descargar todo y restaurarlo.

## Desarrollo

```sh
npm run dev        # recarga en vivo en http://localhost:4748, usa el servidor del 4747
npm test           # reglas, API y MCP
npm run test:live  # fuentes externas reales
npm run build && npm run test:e2e
npm run build && npm run shots  # capturas de la landing, con obras de dominio público
```

Node ejecuta TypeScript directamente. Sin PostgreSQL, Redis ni servicios aparte.

## Documentos

[Análisis](docs/01-analisis.md) · [Producto y plan](docs/02-producto-y-plan.md) · [Arquitectura](docs/03-arquitectura.md) · [Marca y diseño](docs/04-marca-y-diseno.md) · [Validación](docs/05-validacion.md) · [Móvil y nube](docs/06-movil-y-nube.md) · [Compartir](docs/07-compartir.md) · [Perfiles](docs/08-perfiles.md) · [Decisiones](docs/09-decisiones.md) · [Comparación](docs/10-comparacion.md) · [Servicios opcionales](docs/11-servicios-opcionales.md) · [API y MCP](docs/API.md) · [Cambios](CHANGELOG.md)

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Las fallas de seguridad se reportan [en privado](SECURITY.md).

## Licencia

[GNU AGPL v3.0](LICENSE) (`AGPL-3.0-only`). Puedes ofrecer Voyen como servicio; si lo modificas, comparte tu versión con quienes la usan. Las fuentes de datos tienen condiciones propias y algunas no permiten uso comercial.

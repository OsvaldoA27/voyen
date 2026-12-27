# Comparación con los similares

Fecha: 27 de diciembre de 2026. Fuentes: código y propuestas más votadas de [Yamtrack](https://github.com/FuzzyGrim/Yamtrack/issues), [Ryot](https://github.com/IgnisDa/ryot/issues) y [MediaTracker](https://github.com/bonukai/MediaTracker/issues). Los números entre paréntesis son votos. [Floppy](https://github.com/dannyvfilms/Floppy) se revisó por su documentación. De Trakt, Letterboxd, StoryGraph, NeoDB y BookWyrm se tomó su idea central, sin revisar su código.

## Lo que la gente pide y cómo está en Voyen

| Petición | Votos | Voyen |
|---|---|---|
| API REST | Yamtrack 60 | Sí. Es la misma que usa la web |
| Registrar cualquier cosa | Ryot 36 | Sí, con tipos propios |
| Biblioteca pública de solo lectura | Yamtrack 27 | **Se trajo:** página pública por apartados. La biblioteca entera no, a propósito |
| Calificar episodios | Yamtrack 27 | Sí |
| Importar lo ya visto en Jellyfin | Yamtrack 24 | **Se trajo.** Probado contra Jellyfin 12.4 |
| Portadas guardadas localmente | Yamtrack 16 | Sí, reducidas |
| Títulos alternativos | Yamtrack 15 | Sí, y aprende los que confirmas |
| Ordenar pendientes por estreno | Yamtrack 14 | **Se trajo:** "Próximo estreno" |
| Importar de Letterboxd | Yamtrack 12 | Sí |
| Podcasts | Yamtrack 12 | Sí |
| Listas con orden propio | Yamtrack 12 | **Se trajo,** con nota por obra y uso con teclado |
| Resumen del año | Yamtrack 11 | Sí, y se puede compartir |
| Importar de Trakt | MediaTracker 7, Ryot 4 | **Se trajo** |
| Idiomas | Ryot 7 | Español e inglés |
| Importar CSV | MediaTracker 5 | **Se trajo.** Cualquier hoja: reconoce las columnas y se corrigen antes de importar |
| Audiobookshelf | Yamtrack 26 | **Se trajo.** Probado contra la 3.0.1 |
| Música | Yamtrack 21 | **Se trajo:** ListenBrainz, Last.fm, Spotify y YouTube Music |
| Komga | Yamtrack 20 | **Se trajo.** Probado contra un servidor real |
| Kodi | Yamtrack 26 | **Se trajo.** Probado contra Kodi 18 |
| Mandar lo visto a Jellyfin | Yamtrack 17 | **Se trajo.** Probado contra Jellyfin 12.4 |
| Stremio | Yamtrack 37, Ryot 10 | **Se trajo.** Probado contra sus servicios, no con una cuenta real |
| Importar de TV Time | Cerró en julio de 2026 | **Se trajo.** Probado con 6 exportaciones reales anónimas |
| Lo terminado sin calificar | Floppy lo tiene | **Se trajo** y se califica de corrido |
| Géneros y décadas | Simkl y Letterboxd los tienen | **Se trajo** |
| Steam | Sin votos contados | **Se trajo.** Probado con una cuenta real |
| GPodder | Floppy lo tiene | **Se trajo.** Probado contra oPodSync |
| Acciones sobre varias obras a la vez | Yamtrack 12 | **Se trajo,** con deshacer |
| Listas públicas y canal RSS | Floppy lo tiene | **Se trajo** |
| Seguir a otras personas | [Scrob](https://github.com/ellite/scrob) lo tiene | **Se trajo,** entre servidores distintos y sin comentarios |
| Avisar de spoilers en reseñas | Scrob lo tiene | **Se trajo** |
| El mismo código en casa y en la nube | [Loomkeep](https://github.com/Logan2234/loomkeep) lo hace | **Se trajo,** por invitación |
| App instalable | MediaTracker 4 | Sí, con consulta sin conexión |
| Elegir el usuario de Plex | MediaTracker 2 | **Se trajo,** también para Jellyfin |
| Pendientes con varias cuentas | MediaTracker 1 | **Se trajo** y se amplió: "¿Qué vemos hoy?" |

## Donde Voyen aporta algo que no se vio en Yamtrack, Ryot ni MediaTracker

- Registro automático de **lectura** en la web, no solo de video, con permiso sitio por sitio.
- Bandeja "Por confirmar" en vez de adivinar.
- Dice en qué capítulo vas y abre la página exacta.
- Costo por hora de cada suscripción.
- Asistente de IA con permisos y cambios reversibles.
- Recibir una lista, seguir a alguien y comparar gustos entre servidores, sin cuenta central.
- Perfiles de casa con PIN, y registro compartido de lo que vieron juntos.

## Donde los otros van adelante

| Tema | Quién | Decisión |
|---|---|---|
| Más importadores | Ryot y Floppy | La hoja CSV libre cubre los que exportan CSV. Los demás, con un archivo de ejemplo |
| Pocket Casts | Floppy | Se agrega cuando se pueda probar con una cuenta real |
| Entrar con OIDC | Floppy, Ryot | No por ahora. Es una casa, no una empresa. Un proxy con acceso propio lo cubre |
| Listas que se llenan solas | Floppy | Previstas para la 0.6: ahora que hay página pública, una vista guardada no basta |
| Comentarios en reseñas | Scrob | No. Obligan a moderar contenido ajeno |
| PlayStation | Otros usan [accesos no oficiales](https://psnawp.readthedocs.io/en/stable/additional_resources/README.html) | No. Arriesga la cuenta de la persona |
| Comunidad y tiempo de uso | Los tres | Solo se gana publicando |
| Ejercicio | Ryot | No. Otro producto |
| Juegos de mesa | Yamtrack | Se cubre con un tipo propio, sin catálogo |

## Pendientes que valen la pena, por orden

| Función | Votos | Por qué todavía no |
|---|---|---|
| Mandar a Sonarr y Radarr | Yamtrack 24 | Roza la descarga de contenido, que Voyen deja fuera |

## Floppy, el más cercano

Nació de Yamtrack, también con licencia AGPL, y ya cubre música, audiolibros, podcasts y asistente por MCP. Tiene unas 1,200 estrellas en GitHub y más integraciones. Voyen se distingue en que registra la lectura en la web, abre la página exacta donde ibas, lleva perfiles de casa con "¿Qué vemos hoy?", calcula el costo por hora y corre en un solo proceso con un solo archivo. La instalación de Floppy con Docker incluye además Redis. Lo que se dice aquí de Floppy sale de su documentación del 27 de diciembre de 2026; no se instaló.

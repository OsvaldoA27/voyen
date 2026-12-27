# Comparación con los similares

Fecha: 27 de diciembre de 2026. Fuentes: código y propuestas más votadas de [Yamtrack](https://github.com/FuzzyGrim/Yamtrack/issues), [Ryot](https://github.com/IgnisDa/ryot/issues) y [MediaTracker](https://github.com/bonukai/MediaTracker/issues). Los números entre paréntesis son votos. De Trakt, Letterboxd, StoryGraph, NeoDB y BookWyrm se tomó su idea central, sin revisar su código.

## Lo que la gente pide y cómo está en Voyen

| Petición | Votos | Voyen |
|---|---|---|
| API REST | Yamtrack 60 | Sí. Es la misma que usa la web |
| Registrar cualquier cosa | Ryot 36 | Sí, con tipos propios |
| Biblioteca pública de solo lectura | Yamtrack 27 | Sí, por enlace: obra, lista o año. No la biblioteca entera, a propósito |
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
| Importar CSV | MediaTracker 5 | Netflix, Letterboxd y Goodreads. No un CSV libre |
| App instalable | MediaTracker 4 | Sí, con consulta sin conexión |
| Elegir el usuario de Plex | MediaTracker 2 | **Se trajo,** también para Jellyfin |
| Pendientes con varias cuentas | MediaTracker 1 | **Se trajo** y se amplió: "¿Qué vemos hoy?" |

## Donde Voyen aporta algo que no se vio en los tres

- Registro automático de **lectura** en la web, no solo de video, con permiso sitio por sitio.
- Bandeja "Por confirmar" en vez de adivinar.
- Dice en qué capítulo vas y abre la página exacta.
- Costo por hora de cada suscripción.
- Asistente de IA con permisos y cambios reversibles.
- Recibir una lista de otro servidor sin cuenta central.
- Perfiles de casa con PIN, y registro compartido de lo que vieron juntos.

## Donde los otros van adelante

| Tema | Quién | Decisión |
|---|---|---|
| Música | Ryot, petición en Yamtrack (21) | No. Miles de canciones cambian el producto, y Last.fm y ListenBrainz ya lo hacen |
| Más importadores | Ryot tiene más de 20 | Se agregan cuando alguien los pida con un archivo de ejemplo |
| Comunidad y tiempo de uso | Los tres | Solo se gana publicando |
| Ejercicio | Ryot | No. Otro producto |
| Juegos de mesa | Yamtrack | Se cubre con un tipo propio, sin catálogo |

## Pendientes que valen la pena, por orden

| Función | Votos | Por qué todavía no |
|---|---|---|
| Kodi | Yamtrack 26 | Se puede con la API actual. Falta probarlo con un Kodi real |
| Audiobookshelf | Yamtrack 26 | Tiene API de progreso. Falta decidir cómo contar minutos y capítulos |
| Mandar lo visto a Jellyfin | Yamtrack 17 | Escribir en otro servidor pide guardar una clave y resolver conflictos |
| Komga | Yamtrack 20 | Mismo caso que Audiobookshelf, para manga propio |
| Acciones sobre varias obras a la vez | Yamtrack 12 | Útil tras importar mucho. Es lo siguiente en la interfaz |
| Mandar a Sonarr y Radarr | Yamtrack 24 | Roza la descarga de contenido, que Voyen deja fuera |
| Complemento de Stremio | Yamtrack 37, Ryot 10 | Stremio no avisa cuándo terminas; habría que suponerlo. La extensión cubre su versión web solo si el sitio muestra título y episodio |

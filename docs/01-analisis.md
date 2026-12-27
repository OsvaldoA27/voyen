# Análisis de lo existente

Fecha: 26 de diciembre de 2026. Método: lectura del código de Ryot y Yamtrack (clonados), sus issues más votados, uso de sus demos públicas y pruebas en vivo de cada fuente de datos.

## 1. Conclusión

Un tracker "de todo" ya existe dos veces y es gratis. Lo que no existe es uno que cumpla estas tres cosas a la vez:

1. Registrar solo lo que lees y ves en la web, incluido manga, novelas y YouTube.
2. Contestar en un segundo "¿en qué voy y dónde sigo?".
3. Preguntar cuando no está seguro, en vez de adivinar o perder el dato.

Voyen se construye alrededor de esas tres. El resto (catálogo, listas, gráficas) es requisito, no diferenciador.

## 2. Ryot

| Dato | Valor |
|---|---|
| Estrellas / issues abiertos | 3,716 / 73 |
| Licencia | GPL-3.0, con funciones Pro de pago |
| Tecnología | Rust + React, unas 110 mil líneas, PostgreSQL obligatorio |
| Medios | Libros, series, cine, anime, manga, música, podcasts, audiolibros, juegos, cómics, novelas visuales |

**Qué hace bien.** Es el de mayor cobertura. Tiene más de 20 importadores y ya trae extensión de navegador.

**Qué hace mal, visto en su demo:**

- Cada tarjeta lleva cuatro botones de cuatro colores más insignias negras. La portada queda tapada y nada destaca.
- Muestra "98.0%" sin decir en qué episodio vas. El porcentaje no ayuda a continuar.
- La ficha reparte la información en ocho pestañas. Registrar un avance vive en "Actions", no en la vista inicial.
- "Fitness" (ejercicios y medidas corporales) comparte navegación con el entretenimiento.
- En celular es la misma cuadrícula reducida, con botones de 28 px.

**Su extensión, leída en el código** (`apps/browser-extension/src`):

- `MIN_VIDEO_DURATION_SECONDS = 600`: ignora videos de menos de 10 minutos.
- El título sale del primer `<h1>` de la página, o de `document.title`.
- Solo busca elementos de video: no registra lectura web.
- Pide acceso a todos los sitios (`*://*/*`).

**Lo que piden sus usuarios:** registrar cualquier cosa (36 votos, el más votado, abierto), Stremio (10), idiomas (7), página de progreso (4), mejor manga (3, cerrado).

## 3. Yamtrack

| Dato | Valor |
|---|---|
| Estrellas / issues abiertos | 3,981 / 454 |
| Licencia | AGPL-3.0 |
| Tecnología | Django, unas 79 mil líneas, SQLite o PostgreSQL, Redis obligatorio |
| Medios | Cine, series, anime, manga, juegos, libros, cómics, juegos de mesa |

**Qué hace bien.** Interfaz más limpia que la de Ryot, con "5 / 6 episodios" y botón de sumar en la tarjeta. Registro de historial y calendario.

**Qué hace mal, visto en su demo:**

- "In Progress" muestra 362 elementos e incluye los que ya están al día (8/8, 2/2). No distingue lo que puedes continuar.
- La barra lateral tiene un renglón por tipo de medio: 15 destinos.
- El buscador obliga a elegir el tipo antes de escribir.
- No guarda plataforma, dispositivo ni con quién lo viste: su modelo `Media` no tiene esos campos.
- Sin YouTube, sin podcasts y sin extensión propia.

**Lo que piden sus usuarios:** API REST (60), Stremio (37), biblioteca pública de solo lectura (27), calificar episodios (27), Kodi (26), Audiobookshelf (26), guardar portadas (16), títulos alternativos (15), reactivar una serie al salir temporada (17).

## 4. Otros

| App | Lección |
|---|---|
| Trakt | Subió de 30 a 60 USD al año y limitó las apps conectadas en cuentas gratis. Tu historial no debe depender de un tercero. |
| Letterboxd | Un diario bonito vale más que cien funciones. |
| MAL-Sync (GPL-3.0) | Demuestra que el registro automático de anime y manga desde el navegador funciona. Su costo es mantener adaptadores por sitio. |
| Omniphile, Sequel, Refract | Buen diseño, pero cerradas, sin web o con lo útil de pago. |

Los datos de Trakt y Omniphile vienen de blogs de competidores suyos.

## 5. Fuentes de datos, probadas en vivo

| Fuente | Medios | Clave | Condiciones | Decisión |
|---|---|---|---|---|
| TVmaze | Series | No | CC BY-SA 4.0, citar y enlazar; 20 llamadas cada 10 s | Base |
| Kitsu | Anime | No | Responde sin clave. Términos no verificados | Base |
| MangaBaka | Manga, manhwa, novelas | No | CC BY-NC-SA 4.0, atribución visible, sin uso comercial | Base |
| Open Library | Libros | No | 1 llamada por segundo, guardar respuestas; prioriza proyectos abiertos | Base |
| Wikidata / Wikipedia | Cine, juegos | No | Datos CC0. Los pósters de Wikipedia suelen tener derechos: solo copia local personal | Base |
| gPodder + RSS | Podcasts | No | Términos no verificados | Base |
| YouTube oEmbed | Video | No | Título, canal y miniatura | Base |
| TMDB | Cine, series, dónde ver | Sí, gratis | No comercial, logo y aviso, caché máxima de 6 meses | Opcional, recomendada |
| **AniList** | Anime, manga | No | **Prohíbe su uso en trackers competidores** | **Descartada** |
| Google Books | Libros | Sí | Sin clave respondió 429 con cuota 0 | Descartada |
| iTunes Search | Podcasts | No | Contenido solo para promover su tienda | Descartada |
| MangaDex | Manga | No | Permitida citando la fuente; MangaBaka ya la cubre | No necesaria |
| IGDB | Juegos | Sí (Twitch) | No verificada | Después |
| Spotify | Música | Sí | 5 usuarios y dueño Premium en modo desarrollo | API descartada. Se importa su archivo de historial |
| MusicBrainz y Cover Art Archive | Portadas de discos | No | Una petición por segundo | Base desde la 0.3.0 |
| ListenBrainz | Historial de música | No para leer | Datos abiertos | Desde la 0.3.0 |
| Last.fm | Historial de música | Sí, gratis | Uso no comercial | Opcional desde la 0.3.0 |

**AniList es el hallazgo importante.** Muchos proyectos la usan, pero sus términos la prohíben en "Anime/Manga list/tracker services" salvo autorización. Un proyecto que quiere ser comunitario no puede empezar incumpliendo eso.

## 6. Historial de plataformas

| Plataforma | Vía |
|---|---|
| Netflix | CSV por perfil. Trae título y fecha, sin número de episodio |
| YouTube | Google Takeout en JSON. La API no es una vía confiable para el historial |
| Letterboxd, Goodreads | CSV |
| MyAnimeList | XML |
| Jellyfin, Plex | Webhook. Plex exige Plex Pass |
| Todo lo demás | Extensión de navegador o registro manual |

## 7. Riesgos

| Riesgo | Respuesta |
|---|---|
| Registrar cansa y se abandona | Un toque para avanzar, deshacer siempre, captura automática |
| Los sitios cambian y rompen la detección | Detector genérico (metadatos, título y URL) antes que adaptadores por sitio |
| Coincidencias equivocadas | Bandeja "Por confirmar" y alias que se aprenden |
| Una fuente cierra | Fuentes intercambiables; los datos propios nunca dependen de ellas |
| Privacidad | Todo local; la extensión pide permiso sitio por sitio |
| Licencias al abrirlo | Solo fuentes que admiten uso no comercial; ningún código copiado de Ryot, Yamtrack o MAL-Sync |

## 8. Qué se trajo del mercado

| Función | Cómo quedó en Voyen |
|---|---|
| Calendario de estrenos | Suscripción iCalendar con dirección secreta |
| Avisos | Resumen matutino por ntfy, Discord o Gotify |
| Calificación por episodio | En cada registro, además de la de la obra |
| Sagas y secuelas | Enlace automático si la fuente las conoce, y sagas propias |
| Dónde ver | Botón que abre la página exacta, la obra en el servicio o su buscador |
| Vistas agrupadas | Biblioteca por plataforma y por saga |
| Asistente de IA | Servidor MCP propio |

**Para después:** ver [Comparación](10-comparacion.md), que sustituye esta lista.

### Referencia para el asistente: Drasil

Se revisó el servidor MCP de Drasil (repositorio `yggdrasil`). De ahí vienen los niveles de permiso, saber qué asistente hizo cada cambio, poder deshacerlo y tratar el contenido como datos y no como instrucciones. Voyen cambia cuatro cosas:

- Funciona por HTTP en el mismo puerto, no como proceso local, así que también sirve a distancia.
- Son 11 herramientas y no unas 80: el modelo elige mejor y gasta menos contexto.
- Los permisos los aplica el servidor. Un acceso de asistente no abre la API ni al revés.
- Comprueba errores típicos de un modelo: temporada sin indicar, episodio que no existe, fecha futura o registro repetido.

## Fuentes

- https://github.com/IgnisDa/ryot y https://demo.ryot.io
- https://github.com/FuzzyGrim/Yamtrack y https://yamtrack.fuzzygrim.com
- https://anilist.gitbook.io/anilist-apiv2-docs/docs/guide/terms-of-use
- https://www.themoviedb.org/api-terms-of-use
- https://www.tvmaze.com/api
- https://openlibrary.org/developers/api
- https://mangabaka.org/about/data-license
- https://performance-partners.apple.com/search-api
- https://getrefract.app/what-happened-to-trakt
- https://techcrunch.com/2026/02/06/spotify-changes-developer-mode-api-to-require-premium-accounts-limits-test-users/

# Producto y plan de trabajo

## Promesa

**Voyen sabe en qué vas.** Películas, series, anime, manga, libros, novelas, videos, podcasts y juegos en un solo lugar tuyo, con lo que viste, cuándo, dónde y con quién.

## Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Alcance | Una persona o una casa | Con un solo perfil la app no muestra nada de varias personas |
| Despliegue | Un contenedor y un archivo de datos | Ryot exige PostgreSQL y Yamtrack exige Redis |
| Base de datos | SQLite, incluida en Node | Respaldar es copiar un archivo. Sustituye la idea inicial de PostgreSQL + Prisma |
| Servidor | Hono sobre Node, TypeScript sin compilar | Una API REST única para la web, la extensión y terceros. Sustituye a Next.js |
| Web | React + Vite, instalable | Una app detrás de sesión no gana nada con render en servidor |
| Estilos | CSS propio con variables | La marca no debe parecerse a una librería |
| Idiomas | Español e inglés desde el inicio | Añadirlos después cuesta más; es petición abierta en Ryot |
| Licencia | AGPL-3.0-only | Permite ofrecerlo como servicio y obliga a compartir las mejoras a quien lo haga con una versión modificada |
| Listas largas | "Ver más", no páginas | Conserva el lugar donde ibas. El diario se agrupa por mes y salta a una fecha |
| Plataformas | Vista de la biblioteca, no una sección aparte | La pregunta diaria es en qué voy, no dónde |

## Reglas del modelo

1. **El historial es la verdad.** Cada vez que ves o lees algo se crea un evento. El avance se calcula a partir de ellos.
2. **La fecha puede ser desconocida.** "Ya la había visto" cuenta en totales, pero no ensucia las gráficas por día.
3. **Repetir no borra.** Volver a ver una serie abre una vuelta nueva y conserva la anterior.
4. **Un canal es una obra; sus videos son eventos.** Así 5,000 videos de YouTube no entierran la biblioteca.
5. **Ante la duda, preguntar.** Una captura sin coincidencia exacta va a "Por confirmar". Al resolverla se guarda el alias.
6. **Al día no es pendiente.** Una serie vista hasta el último episodio emitido sale de "Seguir" y vuelve sola cuando hay uno nuevo.

7. **Una temporada no es otra obra.** Las temporadas viven dentro de la serie. Si la fuente las separa, como suele pasar en anime, se enlazan como relacionadas y pueden formar una saga.
8. **Una versión es una etiqueta.** Extendida, doblada u otra edición no duplican la obra.

## Qué sale en el banner de Inicio

No son los primeros ni los últimos, sino lo más útil de retomar, sin repetir y con seis como máximo:

1. Donde te quedaste.
2. Hasta dos con episodio nuevo en los últimos 14 días.
3. La que está por terminar, desde 80%.
4. La que olvidaste hace más de 30 días.
5. Un pendiente que cambia cada día.
6. Otras en curso, hasta juntar cinco.

## Alcance de la versión 1

- [x] Cuenta, sesión y tokens de acceso
- [x] Búsqueda única en todas las fuentes
- [x] Tipos propios ("registrar cualquier cosa")
- [x] Inicio: en qué voy, un toque para avanzar, enlace para seguir, próximos episodios
- [x] Biblioteca con filtros
- [x] Ficha con avance, episodios, historial, calificación, notas y dónde ver
- [x] Diario por día
- [x] Números: horas, medios, plataformas, abandonos, pendientes y costo por hora de suscripciones
- [x] Por confirmar, con alias aprendidos
- [x] Extensión de navegador para video y lectura
- [x] Importar Netflix, YouTube, Letterboxd, Goodreads y MyAnimeList, con vista previa
- [x] Webhooks de Jellyfin y Plex
- [x] Exportar, restaurar y respaldar
- [x] App instalable con "compartir a Voyen"
- [x] Docker
- [x] Banner de Inicio, abrir en el servicio, sagas y vistas por plataforma
- [x] Calendario, avisos y configuración desde la interfaz
- [x] Asistente de IA por MCP, con permisos y deshacer

## Versión 0.2.0

- [x] Perfiles, "¿Qué vemos hoy?", registro en conjunto y recomendaciones en casa ([detalle](08-perfiles.md))
- [x] Listas, enlaces públicos y recibir de otro Voyen ([detalle](07-compartir.md))
- [x] Metas del año y tiempo restante
- [x] Importar de Trakt y de Jellyfin

## Versión 0.3.0

- [x] Música: ListenBrainz, Last.fm, Spotify y YouTube Music
- [x] Audiobookshelf, Komga y audiolibros
- [x] Importar cualquier hoja CSV
- [x] Acciones sobre varias obras y vistas guardadas
- [x] Un día como hoy, títulos ocultos y comparación entre años

## Versión 0.4.0

- [x] Página de una serie en la extensión, y enlace exacto de cada episodio
- [x] Kodi, GPodder, Steam y Stremio. Mandar lo visto a Jellyfin
- [x] TV Time, y series bien reconocidas en el historial de Netflix
- [x] Elegir a mano las fichas ambiguas
- [x] Calificar de corrido, géneros y décadas

## Versión 0.5.0

- [x] Página pública con enlaces, reseñas y obras ocultas ([detalle](07-compartir.md))
- [x] Seguir a personas de cualquier Voyen y comparar gustos
- [x] Canal Atom y puerto solo público
- [x] Modo nube por invitación ([detalle](06-movil-y-nube.md))

## Lo que sigue

| Versión | Qué | Condición |
|---|---|---|
| 0.6 | Correo, respaldo externo, registro abierto en la nube y OpenID Connect, todos opcionales ([diseño](11-servicios-opcionales.md)) | Sin configurarlos, nada cambia |
| 0.7 | Traer datos de Yamtrack y Floppy. Avance de KOReader. Listas que se llenan solas | Probar cada una contra el programa real |
| 0.8 | Acompañante para Android: lee la notificación de lo que suena o se ve y lo manda a "Por confirmar" | Un teléfono físico para probarlo |
| Sin fecha | RetroAchievements y Xbox | Hace falta una cuenta real de cada uno |

Lo que sigue y lo descartado, con motivos, está en [Comparación](10-comparacion.md).

## Fuera de la versión 1, a propósito

Red social con muro, comentarios o mensajes, recomendaciones generadas por Voyen (un asistente conectado sí puede sugerir a partir de tu lista), app nativa (sus bases están en `06-movil-y-nube.md`), descarga o reproducción de contenido. La música también quedó fuera de la versión 1 y entró en la 0.3.0 (D24).

## Fases

| Fase | Entrega | Se acepta cuando |
|---|---|---|
| 1. Núcleo | Base de datos, sesión, eventos, avance | Las pruebas cubren episodios, capítulos, páginas, vueltas y borrados |
| 2. Fuentes | Siete fuentes y portadas locales | Cada una responde en vivo |
| 3. Captura | Coincidencias, bandeja, webhooks, extensión | La misma captura dos veces cuenta una vez |
| 4. Importar | Cinco formatos | Importar dos veces no duplica |
| 5. Interfaz | Marca y todas las pantallas | Revisada en claro, oscuro, celular y escritorio |
| 6. Validación | Extremo a extremo, seguridad, accesibilidad, Docker | Todo en verde y documentado en `05-validacion.md` |

## Criterio de corte

Tras un mes de uso real: si dejaste de registrar, no se agregan funciones. Se quita fricción o se cierra el proyecto.

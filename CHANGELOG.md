# Cambios

## 0.5.0 - 27 de diciembre de 2026

### Nuevo

- **Tu página pública.** Una sola dirección con tus favoritas, en qué vas, reseñas, listas, números y tus enlaces a otros sitios. Tú eliges qué se ve y nace apagada.
- **Reseñas,** aparte de las notas privadas, con aviso de spoilers. Cualquier obra se puede ocultar de tu página.
- **Seguir a otras personas,** estén en tu Voyen o en otro: sus novedades, en qué coinciden, lo que le gustó y no has visto, y lo que los dos tienen pendiente. Sin cuenta central y sin aviso a la otra persona.
- **Canal Atom** de cada página, para leerla desde cualquier lector.
- **Puerto solo público** (`PUBLIC_PORT`, `compose.public.yml`): enseña lo que compartes y nada más. Es el que conviene abrir a internet.
- **Dirección pública** en Ajustes, para que los enlaces salgan con la que usan otros.
- **Modo nube,** para quien quiera dar cuentas a otras personas: un subdominio y un archivo de datos por cuenta, alta por invitación, límite de espacio y cierre de cuenta inmediato (`compose.cloud.yml`).

### Corregido

- Las notas ahora se llaman "Notas privadas", para no confundirlas con una reseña.
- Fuera de la sesión, el avance de una serie no decía la temporada.
- El año compartido contaba como terminadas obras que terminó otra persona de la familia.
- Recargar o cerrar la página justo después de tocar algo podía perder ese cambio, sobre todo en Safari.
- Una portada que en realidad era un SVG o un podcast mal formado podían detener el servidor. Más en la [validación](docs/05-validacion.md#seguridad).

## 0.4.0 - 27 de diciembre de 2026

### Nuevo

- **La extensión entiende la página de una serie.** Reconoce título, temporada y episodio, te dice dónde vas en tu Voyen y anota juntos los que el sitio marca como vistos y te faltan. Se guardan sin fecha.
- **Un solo permiso para todas las plataformas,** en vez de activarlas una por una. YouTube va aparte, porque anotaría cada video.
- Al registrar un capítulo puedes incluir los anteriores que falten.
- La extensión avisa cuando tu Voyen trae una versión más nueva.
- **Kodi y GPodder.** Lo que ves en Kodi y los podcasts que terminas en AntennaPod y similares, leídos cada 15 minutos.
- **Cada episodio se abre desde su lista,** en el servicio donde vienes viendo la serie o en el que elijas. La extensión aprende la dirección de todos los episodios al abrir la página de una serie que ya tienes, y Voyen va directo.
- **El historial de Netflix distingue series de películas.** Antes cada episodio sin la palabra "Temporada" entraba como película. Ahora los reconoce, te deja corregir y ofrece reparar lo que ya habías traído.
- **Elegir a mano** las fichas con nombre ambiguo, una tras otra y con sus portadas.
- **Stremio.** Lo que ves ahí, con su avance por episodio. Tu contraseña no se guarda.
- **Importar de TV Time,** que cerró en julio de 2026: la exportación de la app y la de datos personales.
- **¿Qué te pareció?** En Inicio calificas de corrido lo que terminaste. En la biblioteca hay un filtro para lo que falta.
- **Géneros y décadas** en Números.
- **Steam.** Las horas que ya llevas en cada juego, y después cada sesión con su fecha.
- **Mandar lo visto a Jellyfin.** Marca allá lo que anotaste aquí. Nunca desmarca.
- El registro automático funciona en reproductores que no dicen qué episodio es, si lo abriste desde la lista de la serie.

### Corregido

- Los sitios que siguen contando entre temporadas, como Crunchyroll, anotaban el episodio 171 de una temporada de 13.
- La extensión proponía "Video" para cualquier serie, y dejaba el nombre del sitio en el título.
- En el teléfono, una ficha con títulos largos se salía de la pantalla.
- El texto de la extensión se veía más chico de lo debido.

Quien ya tenía la extensión debe descargarla otra vez desde Ajustes, Conexiones.

## 0.3.0 - 27 de diciembre de 2026

### Nuevo

- **Música.** Artistas, discos y canciones por periodo, con portada, tiempo, lo que suena ahora y tu historial. Se anota sola desde cualquier app que envíe a ListenBrainz (Web Scrobbler, Pano Scrobbler), desde tu cuenta de ListenBrainz o Last.fm, o trayendo tu historial de Spotify, YouTube Music y ListenBrainz.
- **Audiobookshelf y Komga.** Voyen lee cada 15 minutos lo que oíste y leíste en tus servidores, con portada. Lo que no tenías se agrega solo.
- **Audiolibros** como tipo propio, por minuto.
- **Cambiar varias obras a la vez** en la biblioteca: estado, favoritas, etiquetas, lista o quitar. Se puede deshacer.
- **Vistas guardadas:** los filtros de la biblioteca con nombre, en todos tus equipos. También se filtra por favoritas.
- **Importar cualquier hoja CSV,** como la de IMDb, StoryGraph, Simkl o una propia. Reconoce las columnas y se corrigen antes de importar.
- **Un día como hoy** en el inicio: lo que veías en esta fecha otros años.
- **Ocultar títulos** de los episodios que no has visto, también en el calendario y los avisos.
- Los números de un año se comparan con el anterior hasta la misma fecha.
- Los importadores aceptan el .zip o .gz tal como lo entrega cada servicio, y varios archivos a la vez.

### Cambia

- Lo de YouTube Music en Google Takeout va a Música. Antes se anotaba como canal.

### Corregido

- Una fecha enviada por la API sin hora se guardaba en el día anterior en América.
- Una fuente que responde con una página de aviso da un error claro.

## 0.2.0 - 27 de diciembre de 2026

### Nuevo

- **Perfiles para la familia:** administrador, miembro e infantil, con color y PIN. En un equipo de la casa pregunta "¿Quién eres?" al abrir.
- **¿Qué vemos hoy?** cruza los pendientes de quienes van a ver, por tiempo y plataforma.
- **Lo vimos juntos** anota en varios diarios a la vez, y **Recomendar en casa** llega como aviso.
- **Listas** con orden y nota por obra.
- **Enlaces públicos** de una obra, una lista o tu año, con vista previa, vencimiento y apagado. Otro Voyen los recibe por enlace o archivo.
- **Metas del año** y tiempo que falta para terminar una obra.
- **Importar** de Trakt y lo ya visto en Jellyfin.
- Plex y Jellyfin reparten lo visto según el usuario.
- Orden por próximo estreno en la biblioteca.
- **HTTPS incluido** con `compose.https.yml`, en este equipo o con dominio propio.
- Guía al entrar por primera vez, con recorrido por la pantalla y lista de primeros pasos. Se repite desde el menú de cuenta.
- Menú de cuenta con perfil y cierre de sesión en todas las pantallas, y casilla para mantener la sesión iniciada.
- La extensión se descarga desde Ajustes, con los pasos para instalarla.
- Botón de tema claro y oscuro en el encabezado de la presentación.
- La extensión reconoce WEBTOON y abre enlaces compartidos en tu Voyen.

### Corregido

- Un archivo sin metadatos en Jellyfin se perdía. Ahora se lee el episodio de su nombre.
- El asistente estimaba la duración de los pendientes porque no la recibía.
- La presentación entrega la dirección completa de su imagen, que WhatsApp y Discord necesitan.
- En el teléfono, un toque lento sobre un botón seleccionaba su texto.
- Corregir o unir una ficha ya no puede afectar a otra persona.

### Al actualizar

La base se convierte sola al arrancar. Quien ya tenía cuenta queda como administrador, con toda su biblioteca. Copia antes la carpeta de datos: una versión anterior no abre la base nueva.

## 0.1.0 - 26 de diciembre de 2026

Primera versión: registro, avance, fuentes, extensión, importadores, números, calendario, avisos y asistente de IA.

# Cambios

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

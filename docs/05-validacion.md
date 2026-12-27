# Validación

Fecha: 27 de diciembre de 2026.

Versión 0.5.0. Lo que dice una versión anterior entre paréntesis se comprobó en ella y no se repitió. Los servicios reales (Kodi, Steam, Stremio, TV Time, Audiobookshelf, Komga, ListenBrainz) se probaron en la 0.3.0 o la 0.4.0.

## Verificado

| Prueba | Resultado |
|---|---|
| Reglas, API y asistente (`npm test`) | 201 de 201 |
| Navegador (`npm run test:e2e`) | 65 de 65. Incluye página pública, reseñas con spoilers, seguir y comparar, el puerto público, crear y cerrar una cuenta en la nube, perfiles, reparar un historial de Netflix, calificar de corrido, PIN, listas, enlaces públicos, la extensión, música, hojas CSV, acciones en lote y vistas guardadas |
| Firefox, Safari (WebKit), iPhone 15 y Pixel 7 emulados | El recorrido completo pasa en los cuatro: cuenta, registro, lista, enlace y perfiles |
| Fuentes reales (`npm run test:live`) | 10 de 10 sin clave (0.4.0). Las 2 de TMDB pasaron con clave en la 0.2.0 |
| TMDB con clave real (0.2.0) | Reconoce las dos claves que entrega y rechaza una falsa. Trae títulos en español, episodios, sagas y dónde verla en México |
| Safari 26 en el simulador de iPhone 17 Pro, por HTTPS (0.2.0) | Seis pantallas sin desbordes, contexto seguro y copia sin conexión activa. El formulario se llenó por código: el simulador no dejó escribir |
| Chrome 133 en el emulador de Android (0.2.0) | Entrada y seis pantallas sin desbordes ni errores |
| HTTPS con Caddy (`compose.https.yml`) (0.2.0) | Redirige desde HTTP, cookie segura y certificado propio válido |
| Dos servidores por internet (0.2.0) | Uno leyó y guardó la lista del otro. La vista previa lleva imagen con dirección completa |
| Jellyfin 12.4 real con su complemento Webhook 22 (0.2.0) | A medias no anota y al terminar sí. Reparte entre dos usuarios e importa el historial anterior |
| ntfy real (0.2.0) | Recibe el aviso con acentos y saltos de línea |
| Asistente real (Claude Code por MCP) (0.2.0) | Consulta, anota el siguiente episodio y lo deshace |
| Extensión, detección en sitios reales (0.2.0) | YouTube y WEBTOON reconocen obra y número. Wikipedia, xkcd y Gutenberg no generan registros falsos |
| ListenBrainz real | 10,000 escuchas en 14 s. Repetir no duplica y lo borrado no vuelve. Un usuario que no existe da un error claro |
| MusicBrainz y Cover Art Archive | Encuentran portadas. MusicBrainz a veces pide esperar y se reintenta después |
| Kodi 18, oPodSync y Jellyfin 12.4 reales | Lo visto llega en orden y con su hora, repetir no duplica, lo borrado no vuelve y las claves malas se rechazan. Kodi fue una versión sin pantalla y no la más nueva. AntennaPod se simuló con los avisos que manda |
| Steam con una cuenta real | Los 8 juegos con horas entran con los mismos minutos que da Steam, y los 3 sin jugar no. Rechaza la clave falsa, el perfil que no existe y el que oculta sus juegos. Las sesiones nuevas solo se probaron simuladas |
| Stremio, sin cuenta real | El orden de los episodios y lo visto se leen bien contra sus servicios en tres series (67, 1242 y 28 videos). Rechaza una cuenta y una sesión falsas. **Falta probarlo con una cuenta de verdad** |
| TV Time | 6 exportaciones reales anónimas, sin renglones perdidos. Repetir no duplica |
| Historial de Netflix real | De 378 películas, 213 eran episodios de 15 series. Se repararon en una copia, sin perder registros |
| Audiobookshelf 3.0.1 y Komga reales | Sesiones, terminados, tomos y portadas. Leer dos veces no duplica. Rechaza claves malas |
| Seguir entre dos Voyen | Dos servidores reales por HTTP: leer, comparar, actualizar, conservar la copia si el otro se cae y vaciarla si apaga su página |
| Puerto público | Con un acceso válido, las rutas privadas responden 404 |
| Modo nube en Docker, por HTTPS | Alta con invitación, entrada, cookie segura limitada al subdominio y datos con permiso solo para su dueño. A una cuenta que no existe no se le da certificado. Con certificados propios en `localhost`, no con un dominio público |
| Accesibilidad con axe, WCAG A y AA | Sin faltas, en claro y oscuro |
| Desbordes horizontales | Ninguno a 360, 375, 768, 1440 y 2340 px |
| Dependencias (`npm audit`) | 0 vulnerabilidades conocidas |
| Docker | Construye, corre sin root, en solo lectura y sin privilegios |
| Actualizar desde la versión anterior | La base se convierte y conserva todo |

axe no evalúa el contraste del texto sobre imágenes. Eso se revisó a ojo en capturas.

## Velocidad

En el equipo de desarrollo, con 3,000 obras y unos 63,000 registros. Inicio, biblioteca, números, acciones en lote y CSV se midieron en la 0.3.0; plataforma, diario, qué vemos hoy, listas y enlaces, en la 0.2.0.

| Vista | Tiempo |
|---|---|
| Inicio | 82 ms |
| Biblioteca | 11 ms |
| Por plataforma | 136 ms |
| Diario | 1 ms |
| Números, todo el tiempo | 186 ms |
| ¿Qué vemos hoy?, dos personas | 92 ms |
| Lista de 400 obras | 46 ms |
| Enlace público de 400 obras | 8 ms |
| Página pública completa, con 451 obras reales (0.5.0) | 42 ms |
| Cambiar 1000 obras a la vez | 21 ms |
| Importar 5000 filas de una hoja CSV | 0.8 s |
| Importar 200,000 escuchas | 5.6 s |
| Música, con 200,000 escuchas | 176 a 603 ms |

La página principal pesa 140 KB de JavaScript comprimido.

## Fallos encontrados al ampliar las pruebas

- Unir dos fichas perdía las etiquetas y la saga de una de ellas.
- Si Wikidata o Wikipedia pedían esperar, no se podía agregar una película. Ahora se guarda y se completa después.
- "Ignorar siempre" no se podía revertir desde la interfaz.

- Guardar el servidor o el perfil en Ajustes se quedaba colgado: dos definiciones de la misma consulta.
- Un archivo sin metadatos en Jellyfin se perdía.
- Una fecha enviada por la API sin hora se guardaba en el día anterior en América.
- El asistente no recibía la duración de los pendientes y la inventaba.
- El historial de Netflix guardaba como película cada episodio sin la palabra "Temporada". Solo se vio con un historial real.

## Seguridad

Se revisaron acceso, permisos, entradas y descargas externas. Se corrigió:

- El límite de intentos de contraseña se podía evadir con peticiones simultáneas.
- El respaldo del día se borraba antes de tener listo el nuevo.
- Los archivos de datos se creaban legibles para otros usuarios del equipo.

Antes de la 0.2.0, una segunda revisión independiente (un agente de IA que no escribió el código) atacó perfiles y enlaces. Encontró nueve fallos, todos corregidos y casi todos con prueba en `test/api/hardening.test.ts`:

- Quien aparecía en un registro conjunto podía borrar el de la otra persona.
- Un enlace viejo podía enseñar otra obra, porque la base reutiliza el número de lo borrado.
- Un enlace público podía llevar la dirección con clave de un podcast o portada.
- Las copias de seguridad del mismo día se pisaban.
- Un perfil nuevo podía heredar lo que Plex o Jellyfin mandaba al que se borró.
- Al entrar otra persona quedaba la copia sin conexión de la anterior.
- Entrar a la cuenta propia borraba los intentos fallidos contra otra.
- El calendario seguía activo al convertir un perfil en infantil.
- Las listas muy grandes y algunos enlaces mal escritos daban error.

Antes de la 0.3.0 se repitió la revisión sobre lo nuevo. No encontró forma de ver o cambiar datos de otro perfil. Encontró doce fallos, todos corregidos y casi todos con prueba en `test/api/hardening-0.3.test.ts`:

- Una edición más larga que la registrada detenía para siempre la lectura de Audiobookshelf, y rechazaba una hoja entera.
- Una conexión nueva podía heredar el avance de la que se acababa de quitar.
- El archivo corto de Spotify y el completo contaban dos veces la misma canción.
- Las canciones que el teléfono entrega tarde no llegaban nunca.
- Lo que ninguna fuente reconoce se buscaba otra vez cada 15 minutos.
- Quien dejaba de administrar conservaba sus servidores conectados.
- Las hojas leían mal "Visto: Sí", las fechas escritas con el mes en español, "2h 35min" y "1,138".
- El .zip de Letterboxd podía traer también lo borrado. Esto se probó con un archivo de ejemplo, no con uno real.
- Un nombre de artista enorme congelaba el servidor, y una hoja de 200,000 filas daba error.
- Deshacer un cambio en lote pisaba lo editado después.
- La portada de un disco podía quedar cambiada tras vaciar la música.

No es una auditoría externa.

Antes de la 0.5.0 se repitió sobre lo compartido y el modo nube. No encontró forma de leer, cambiar o hacerse pasar por otra cuenta, ni de alcanzar la red del servidor. Sí encontró que una cuenta podía detener a las demás. Los ataques de la revisión se repitieron contra el código corregido, y casi todo quedó con prueba en `test/api/hardening-0.5.test.ts` y `test/cloud/cloud.test.ts`:

| Fallo | Antes | Ahora |
|---|---|---|
| Un RSS de 80 KB con etiquetas sin cerrar detenía el proceso | 6.2 s | 8 ms |
| Un SVG con nombre de PNG ocupaba los hilos y nadie podía entrar | Más de 30 s sin respuesta | Se rechaza; entrar tarda 0.2 s |
| Seguir 100 páginas enormes agotaba la memoria | El proceso moría con 1 GB | Tope de 40 MB por persona; 350 MB en uso |
| Una obra oculta se notaba en los números y en el año compartido | Tipo, minutos y día | Nada |
| Cerrar una cuenta mientras bajaba una portada dejaba el archivo | Quedaba | No queda |
| Una cuenta que no abría detenía esa tarea de fondo para todas | Hasta reiniciar | Se salta y se anota |
| Una fila de portadas bloqueaba la búsqueda de los demás | Hasta 5 min | Van por filas separadas |
| Un servidor seguido que pide esperar retrasaba a todos | Hasta 10 min por página | Se deja para la siguiente vuelta |
| Una página ajena con fechas inventadas dejaba la pantalla en blanco | Sin menú | Se rechaza, y un error de dibujo no se lleva el menú |
| Equivocarse de contraseña en una cuenta bloqueaba a las demás de la misma red | Sí | No |

También: tope de obras por página pública, límite de espacio mal medido si la carpeta de datos se llama `backups`, un año imposible impedía que te siguieran, cerrar dos veces a la vez daba error, y un corte de luz al crear una cuenta gastaba la invitación.

Al corregir apareció otro: en "terminadas" del año contaban las obras terminadas por otra persona de la familia.

## Sin verificar

| Qué | Por qué |
|---|---|
| Last.fm con una clave válida | Se probó con respuestas de ejemplo y con una clave falsa |
| Plex real | Los avisos exigen Plex Pass. Se probó con mensajes de ejemplo |
| La nube con un dominio público, certificados de Let's Encrypt y muchas personas a la vez | No hay un servidor contratado. Se probó en `localhost` |
| El puerto público detrás de Tailscale Funnel | Abre algo a internet: lo decide quien instala |
| Un teléfono físico | Se probó en simulador de iPhone y emulador de Android, no en un aparato |
| La extensión en Netflix, Crunchyroll, HBO Max y sitios con verificación contra robots | Piden cuenta o bloquean navegadores automáticos. Crunchyroll y HBO Max se probaron con réplicas hechas a partir de capturas de pantalla, con la extensión instalada en Chromium |
| La ventana de permisos de Chrome | No se puede pulsar desde una prueba. Se usa una copia con el permiso dado |
| Registro legal del nombre Voyen y revisión de los textos legales | Una búsqueda en la web no encontró otra app con ese nombre, pero no se consultaron los registros de marcas. Es trabajo de un abogado |

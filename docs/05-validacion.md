# Validación

Fecha: 27 de diciembre de 2026.

Versión 0.2.0.

## Verificado

| Prueba | Resultado |
|---|---|
| Reglas, API y asistente (`npm test`) | 110 de 110 |
| Navegador (`npm run test:e2e`) | 39 de 39. Incluye perfiles, PIN, qué vemos hoy, listas, enlaces públicos, recibir y la extensión |
| Firefox, Safari (WebKit), iPhone 15 y Pixel 7 emulados | El recorrido completo pasa en los cuatro: cuenta, registro, lista, enlace y perfiles |
| Fuentes reales (`npm run test:live`) | 12 de 12, con TMDB (`TMDB_KEY=... npm run test:live`). La de juegos pasó aparte, porque Wikipedia limita las corridas seguidas |
| TMDB con clave real | Reconoce las dos claves que entrega y rechaza una falsa. Trae títulos en español, episodios, sagas y dónde verla en México |
| Safari 26 en el simulador de iPhone 17 Pro, por HTTPS | Seis pantallas sin desbordes, contexto seguro y copia sin conexión activa. El formulario se llenó por código: el simulador no dejó escribir |
| Chrome 133 en el emulador de Android | Entrada y seis pantallas sin desbordes ni errores |
| HTTPS con Caddy (`compose.https.yml`) | Redirige desde HTTP, cookie segura y certificado propio válido |
| Dos servidores por internet | Uno leyó y guardó la lista del otro. La vista previa lleva imagen con dirección completa |
| Jellyfin 12.4 real con su complemento Webhook 22 | A medias no anota y al terminar sí. Reparte entre dos usuarios e importa el historial anterior |
| ntfy real | Recibe el aviso con acentos y saltos de línea |
| Asistente real (Claude Code por MCP) | Consulta, anota el siguiente episodio y lo deshace |
| Extensión, detección en sitios reales | YouTube y WEBTOON reconocen obra y número. Wikipedia, xkcd y Gutenberg no generan registros falsos |
| Accesibilidad con axe, WCAG A y AA | Sin faltas, en claro y oscuro |
| Desbordes horizontales | Ninguno a 360, 375, 768, 1440 y 2340 px |
| Dependencias (`npm audit`) | 0 vulnerabilidades conocidas |
| Docker | Construye, corre sin root, en solo lectura y sin privilegios |
| Actualizar desde la versión anterior | La base se convierte y conserva todo |

axe no evalúa el contraste del texto sobre imágenes. Eso se revisó a ojo en capturas.

## Velocidad

Con 3,000 obras, 63,750 registros y dos perfiles, en el equipo de desarrollo:

| Vista | Tiempo |
|---|---|
| Inicio | 45 ms |
| Biblioteca | 9 ms |
| Por plataforma | 136 ms |
| Diario | 1 ms |
| Números, todo el tiempo | 201 ms |
| ¿Qué vemos hoy?, dos personas | 92 ms |
| Lista de 400 obras | 46 ms |
| Enlace público de 400 obras | 8 ms |

La página principal pesa 131 KB de JavaScript comprimido.

## Fallos encontrados al ampliar las pruebas

- Unir dos fichas perdía las etiquetas y la saga de una de ellas.
- Si Wikidata o Wikipedia pedían esperar, no se podía agregar una película. Ahora se guarda y se completa después.
- "Ignorar siempre" no se podía revertir desde la interfaz.

- Guardar el servidor o el perfil en Ajustes se quedaba colgado: dos definiciones de la misma consulta.
- Un archivo sin metadatos en Jellyfin se perdía.
- El asistente no recibía la duración de los pendientes y la inventaba.

## Seguridad

Se revisaron acceso, permisos, entradas y descargas externas. Se corrigió:

- El límite de intentos de contraseña se podía evadir con peticiones simultáneas.
- El respaldo del día se borraba antes de tener listo el nuevo.
- Los archivos de datos se creaban legibles para otros usuarios del equipo.

Antes de la 0.2.0, una segunda revisión independiente (un agente de IA que no escribió el código) atacó perfiles y enlaces. Encontró nueve fallos, todos corregidos y casi todos con prueba en `test/hardening.test.ts`:

- Quien aparecía en un registro conjunto podía borrar el de la otra persona.
- Un enlace viejo podía enseñar otra obra, porque la base reutiliza el número de lo borrado.
- Un enlace público podía llevar la dirección con clave de un podcast o portada.
- Las copias de seguridad del mismo día se pisaban.
- Un perfil nuevo podía heredar lo que Plex o Jellyfin mandaba al que se borró.
- Al entrar otra persona quedaba la copia sin conexión de la anterior.
- Entrar a la cuenta propia borraba los intentos fallidos contra otra.
- El calendario seguía activo al convertir un perfil en infantil.
- Las listas muy grandes y algunos enlaces mal escritos daban error.

No es una auditoría externa.

## Sin verificar

| Qué | Por qué |
|---|---|
| Plex real | Los avisos exigen Plex Pass. Se probó con mensajes de ejemplo |
| Un teléfono físico | Se probó en simulador de iPhone y emulador de Android, no en un aparato |
| La extensión en Netflix, Crunchyroll y sitios con verificación contra robots | Piden cuenta o bloquean navegadores automáticos |
| La ventana de permisos de Chrome | No se puede pulsar desde una prueba. Se usa una copia con el permiso dado |
| Registro legal del nombre Voyen y revisión de los textos legales | Una búsqueda en la web no encontró otra app con ese nombre, pero no se consultaron los registros de marcas. Es trabajo de un abogado |

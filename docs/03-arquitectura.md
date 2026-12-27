# Arquitectura

Un proceso de Node sirve la API y la web compilada. Los datos viven en un archivo SQLite dentro de `DATA_DIR`, junto con las portadas y los respaldos.

```
web, extensión, Plex, Jellyfin, scrobblers     asistente de IA
                  |                                  |
              API REST (Hono)                   MCP (/api/mcp)
                  |
   reglas (library, capture, stats, importers)
          |                     |
       SQLite            fuentes externas
```

## Servidor (`server/`)

| Archivo | Responsabilidad |
|---|---|
| `app.ts` | Rutas, validación con zod, permisos y cabeceras de seguridad |
| `routes/` | Rutas por tema: perfiles, música, acciones en lote, y lo que se comparte (listas, enlaces, casa) |
| `http.ts` | Lo común a las rutas: quién llama, permisos y validación |
| `library.ts` | Obras, eventos, avance y vistas |
| `capture.ts` | Decide qué hacer con lo que llega de fuera |
| `importers.ts` | Netflix, YouTube, Spotify, ListenBrainz, Letterboxd, Goodreads, MyAnimeList, Trakt, Jellyfin |
| `sheet.ts` | Cualquier hoja CSV: qué es cada columna, escalas y fechas |
| `music.ts` | Artistas, discos, canciones y escuchas, con sus portadas |
| `links.ts` · `links/` | Servicios que se leen cada 15 minutos. Un archivo por servicio |
| `bulk.ts` | Cambios sobre varias obras, todo o nada, y cómo deshacerlos |
| `providers.ts` | Una entrada por fuente, todas con la misma forma: `search` y `details` |
| `places.ts` | Servicios donde ver la obra y a dónde lleva el botón |
| `groups.ts` | Biblioteca por plataforma y por saga |
| `lists.ts` · `shares.ts` · `page.ts` | Listas, enlaces públicos y vista previa de esas páginas |
| `together.ts` | Entre perfiles: qué vemos hoy, lo vimos juntos y recomendaciones |
| `media.ts` | Usuarios e historial de Plex y Jellyfin |
| `notices.ts` | Calendario y avisos de estrenos |
| `mcp.ts` · `assistant.ts` | Herramientas del asistente, y registro de sus cambios para deshacerlos |
| `config.ts` | Ajustes del servidor; las variables de entorno mandan |
| `net.ts` | Salidas a internet: esperas por servidor y bloqueo de direcciones privadas |
| `jobs.ts` | Tareas de fondo, imágenes y respaldo |
| `stats.ts` · `portability.ts` · `auth.ts` · `db.ts` | Números, exportar y restaurar, acceso, base y migraciones |

Las reglas no conocen HTTP y las rutas no contienen reglas. Agregar una fuente es agregar una entrada en `PROVIDERS`.

## Web (`web/`)

- `lib/`: lógica sin interfaz (API, formato, idioma, avance, tema).
- `components/`: piezas reutilizables. `components/landing/` solo sirve a la presentación.
- `pages/`: una por pantalla. Las que no son de uso diario se cargan aparte.
- `lib/session.ts`: la única definición de quién usa la app.

## Decisiones que conviene recordar

Las numeradas (D1, D2...) y la guía para agregar funciones están en [Decisiones](09-decisiones.md).

- **El avance no se guarda, se calcula** a partir del historial. Corregir un registro corrige todo.
- **Las migraciones** son una lista en `db.ts`. Solo se agregan al final; nunca se editan las anteriores.
- **Renovar datos no es actividad.** No cambia el orden de Inicio.
- **Un acceso no puede tomar la cuenta.** Contraseña, accesos, exportar y restaurar exigen sesión.
- **Cambiar la contraseña cierra las demás sesiones, no los accesos.** Los de la extensión y el teléfono se revocan en Ajustes.
- **Las direcciones que vienen de fuera** se revisan al conectar, no antes, para que un cambio de DNS no abra la red local.

- **Un acceso tiene un solo alcance:** `app`, `ai-read` o `ai-write`. El de un asistente no abre la API y el de una app no abre MCP.
- **Deshacer no pisa lo que cambiaste después.** Si editaste lo mismo a mano, el cambio del asistente se queda.
- **Las portadas se reducen al guardarlas** (480 px; fondos, 1920 px) en WebP con `sharp`, la única dependencia nativa.
- **El índice `events_work` cubre las consultas de avance.** Quitarle columnas vuelve a leer la tabla completa.

## Límites conocidos

- MCP usa un acceso fijo, sin OAuth. Los conectores web que lo exigen no se conectan; Claude Code y los clientes que aceptan cabeceras, sí.
- Los avisos no salen a direcciones privadas, así que un ntfy en la red local no funciona.

Los atajos deliberados están marcados con `ponytail:` en el código. El principal: el contador de intentos de contraseña vive en memoria y se reinicia con el servidor.

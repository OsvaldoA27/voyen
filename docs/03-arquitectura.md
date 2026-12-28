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

En la raíz solo están los puntos de entrada: `index.ts` arranca, `app.ts` arma la API en orden (y la versión que solo enseña lo público), `schedule.ts` reparte las tareas de fondo y `backup.ts` hace un respaldo a mano. Lo demás se agrupa por tema.

| Carpeta | Qué contiene |
|---|---|
| `core/` | La base que usan todos: `db` (base y migraciones), `net` (salidas a internet, esperas y bloqueo de direcciones privadas), `auth`, `config`, `text` y `errors` |
| `library/` | Tu registro. `works` guarda fichas, `edit` y `merge` las corrigen y unen, `events` anota, `progress` calcula el avance; `card`, `browse`, `home`, `history`, `detail` y `facets` son lo que se lee. `capture` decide qué hacer con lo que llega de fuera. Además `kinds`, `groups`, `lists`, `bulk`, `stats`, `notices` (calendario y avisos) y `music`. `index` es la puerta para quien usa casi todo |
| `sources/` | De dónde salen los datos de una obra. `providers/` tiene un archivo por fuente, todos con `search` y `details`; `providers` las reúne y busca en ellas; `places` dice dónde verla; `jobs` son las tareas de fondo e imágenes |
| `links/` | Servidores y cuentas que se revisan cada 15 minutos, un archivo por servicio. `index` es lo común; `media`, los usuarios de Plex y Jellyfin |
| `transfer/` | Entrar y salir con archivos: `formats/` tiene un lector por formato; `importers` los reúne, enseña qué traerán y los guarda; `sheet` lee cualquier CSV; `portability` exporta y restaura |
| `social/` | `shares` son los enlaces públicos; `profile`, la página de cada persona y su canal Atom; `follow`, leer la de otros y comparar; `together`, lo que pasa entre perfiles |
| `cloud/` | Modo nube: `registry` es el directorio de cuentas e invitaciones, `cloud` reparte cada petición a la cuenta de su subdominio y `cli` son las órdenes de quien opera |
| `assistant/` | `mcp` son las herramientas del asistente; `assistant`, el registro de sus cambios para deshacerlos |
| `routes/` | HTTP, un archivo por tema. `guard` pone cabeceras, límites y la exigencia de sesión; `http` es lo común: quién llama, permisos y validación; `schemas`, lo que varias rutas aceptan igual; `page`, la vista previa de los enlaces; `web`, la interfaz compilada; `cloud`, el límite de espacio y el cierre de cuenta |

Las reglas no conocen HTTP y las rutas no contienen reglas. En `app.ts` el orden importa: lo que se registra después de `requireUser` exige sesión. Agregar una fuente es agregar una entrada en `PROVIDERS`.

## Web (`web/`)

- `lib/`: lógica sin interfaz (API, formato, idioma, avance, tema).
- `components/`: piezas reutilizables, por tema. `ui/` son las básicas (botones, campos, diálogos) y no saben de Voyen; `layout/` es el marco de la página; `work/`, `library/`, `home/`, `music/`, `stats/`, `social/` y `settings/` siguen a cada parte de la app; `landing/` solo sirve a la presentación.
- `styles/`: un archivo por parte, unidos en `index.css`. El orden importa.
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

- **El estado en memoria va por base,** con `perDb`. En la nube hay varias en el mismo proceso y el perfil 1 existe en todas.
- **La red local solo se alcanza con `lan`,** que la nube tiene cerrada. Todo lo demás sale por `safeGet` o a un servidor fijo.
- **Un acceso tiene un solo alcance:** `app`, `ai-read` o `ai-write`. El de un asistente no abre la API y el de una app no abre MCP.
- **Deshacer no pisa lo que cambiaste después.** Si editaste lo mismo a mano, el cambio del asistente se queda.
- **Las portadas se reducen al guardarlas** (480 px; fondos, 1920 px) en WebP con `sharp`, la única dependencia nativa.
- **El índice `events_work` cubre las consultas de avance.** Quitarle columnas vuelve a leer la tabla completa.

## Límites conocidos

- MCP usa un acceso fijo, sin OAuth. Los conectores web que lo exigen no se conectan; Claude Code y los clientes que aceptan cabeceras, sí.
- Los avisos no salen a direcciones privadas, así que un ntfy en la red local no funciona.

Los atajos deliberados están marcados con `ponytail:` en el código. El principal: el contador de intentos de contraseña vive en memoria y se reinicia con el servidor.

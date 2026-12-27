# API

Base: `/api`. JSON en ambos sentidos. Los errores responden `{ "error": "mensaje" }`.

**Acceso.** `Authorization: Bearer <acceso>`. Se crea en Ajustes o con `POST /api/login` y `device`. Las rutas marcadas con * solo funcionan con la sesión de la web.

## Sin acceso

| Ruta | Uso |
|---|---|
| `GET /health` | `{ ok, app, api }` |
| `GET /state` | Si falta crear la cuenta y si hay sesión |
| `GET /credits` | Fuentes de datos |
| `POST /setup` | Crea la primera cuenta, que administra |
| `POST /login` | `{ username, password, device? }` |
| `GET /public/:code` | Lo que muestra un enlace compartido |
| `GET /public/:code/covers/:n` · `/public/:code/card.jpg` | Sus imágenes |
| `GET /public/u/:nombre` | La página pública de una persona. `full=1` trae todo, no solo lo que cabe en pantalla. Es lo que lee otro Voyen para seguirla |
| `GET /public/u/:nombre/covers/:n` · `/card.jpg` · `/feed.xml` | Sus imágenes y su canal Atom |
| `GET /profiles/pick` · `POST /profiles/:id/enter` · `/profiles/leave` | Elegir perfil. Solo en un equipo de la casa |
| `POST /hooks/plex?token=` · `/hooks/jellyfin?token=` | Avisos de esos servidores |

## Obras

| Ruta | Uso |
|---|---|
| `GET /home` | En qué vas, próximos, pendientes y lo último |
| `GET /search?q=&kind=` | Busca en tu biblioteca y en las fuentes |
| `GET /library?kind=&status=&q=&tag=&platform=&sort=&offset=` | Biblioteca. `unrated=1` deja lo terminado sin calificar |
| `GET /unrated?skip=` | Cuántas faltan por calificar y la siguiente. `skip`: números separados por coma |
| `GET /unlinked` | Fichas sin fuente, primero las que más registros tienen |
| `GET /library/ids` | Solo los números de obra, con los mismos filtros. Hasta 1000 |
| `POST /bulk` | `{ ids, actions }`: lo mismo en varias obras. Responde `before` |
| `POST /bulk/undo` | Recibe `before` y deja todo como estaba |
| `GET /groups?by=platform\|saga` | Biblioteca agrupada |
| `GET /facets` | Valores para filtros |
| `POST /works` | Agrega desde una fuente o con `manual` |
| `GET · PATCH · DELETE /works/:id` | Ficha |
| `POST /works/:id/refresh · link · merge · restart` | Renovar, enlazar, unir, volver a empezar |
| `GET /covers/:id · /backdrops/:id` | Imágenes |

## Historial

| Ruta | Uso |
|---|---|
| `POST /works/:id/next` | Registra lo siguiente |
| `POST /works/:id/events` | Registra con detalle |
| `PATCH · DELETE /events/:id` | Corrige o borra |
| `GET /history?before=&kind=&q=` | Diario |
| `GET /stats?year=` | Números |

```sh
curl -X POST http://localhost:4747/api/works/12/events \
  -H "Authorization: Bearer $ACCESO" -H 'Content-Type: application/json' \
  -d '{"season":2,"number":4,"platform":"Netflix","clientId":"6f1c2c1e-2d0b-4b5a-9a3e-0c8f6f7b2a11"}'
```

`clientId` es opcional. Repetirlo devuelve el registro ya existente con `duplicate: true`. `at` acepta fecha y hora, o solo la fecha, que se toma en la zona horaria de la cuenta.

## Música

| Ruta | Uso |
|---|---|
| `GET /music` | Artistas, discos, canciones y tiempo del periodo |
| `GET /music/listens` | Historial |
| `DELETE /music/listens/:id` * · `DELETE /music` * | Quitar una escucha o todas |
| `GET /albums/:id/cover` | Portada |
| `GET /listenbrainz/1/validate-token` · `POST /listenbrainz/1/submit-listens` | Compatibles con ListenBrainz. Los usa cualquier scrobbler que deje cambiar la dirección, con `Authorization: Token <acceso>` |
| `GET · POST /links` * · `POST /links/:id/sync` * · `DELETE /links/:id` * | Servicios conectados. Nunca devuelven la clave |

## Listas y casa

| Ruta | Uso |
|---|---|
| `GET · POST /lists` | Tus listas. Con `?work=` dice en cuáles está |
| `GET · PATCH · DELETE /lists/:id` | Una lista |
| `POST /lists/:id/items` · `PATCH · DELETE /lists/:id/items/:obra` | Agregar, anotar y quitar |
| `PUT /lists/:id/order` | Orden completo |
| `GET /tonight?with=&kind=&minutes=&platform=` | Pendientes en común |
| `GET /suggestions` · `POST /suggestions/:id` | Recomendaciones recibidas |
| `GET /profiles` | Nombres y colores de la casa |

## Capturas

`POST /captures` recibe lo que detecta la extensión: `{ kind, title, season?, number?, url?, platform?, source? }`. Responde con `status`: `logged`, `duplicate`, `pending` o `ignored`. Lo dudoso se resuelve en `/captures/:id/resolve`.

Para un tramo ya visto manda `numberFrom`, `number` y `at: null`. Solo agrega los capítulos que faltan, sin fecha, y responde con `count`. Sin `at`, la fecha es la de ahora.

`POST /captures/check` recibe lo mismo más `episodes: [{ season?, number }]` y no anota nada. Responde con `work` (tu obra y dónde vas, o nulo si no la tienes) y `missing`, los episodios de la lista que no has anotado.

`POST /captures/pages` guarda la dirección de los episodios de una obra que ya tienes. Si no la tienes, no guarda nada.

## Solo con sesión *

`/me/settings`, `/me/profile`, `/me/public`, `/follows`, `/follows/news`, `/follows/refresh`, `/follows/:id`, `/me/password`, `/shares`, `/receive`, `/works/:id/together`, `/works/:id/suggest`, `/tokens`, `/import/*`, `/repair/series`, `/export.json`, `/export.csv`, `/restore`, `/kinds`, `/subscriptions`, `/server`, `/me/calendar`, `/me/tmdb-test`, `/me/notify-test`, `/ai-changes`.

Solo quien administra: crear y cambiar `/profiles`, `/home-device`, `/media-users`, `/server` e `/import/jellyfin`. Un perfil infantil no importa, exporta, comparte ni crea accesos.

En `PATCH /works/:id`, `review`, `reviewSpoiler` y `hidden` deciden qué sale en la página pública; `notes` nunca sale. En `PATCH /lists/:id`, `public` la incluye.

En el puerto de `PUBLIC_PORT` solo responden `/health`, `/state`, `/credits` y `/public/*`. En modo nube, la entrada tiene `POST /cloud/homes` (`{ invite, handle, password }`) y cada cuenta `POST /cloud/close` * (`{ password }`), que la borra.

La web manda `x-voyen-profile` con el perfil que cree usar. Si ya no es ese, la respuesta es 409 y no se anota nada.

`POST /tokens` acepta `scope`: `app` (por defecto), `ai-read` o `ai-write`.

## MCP

`POST /api/mcp`, JSON-RPC sobre HTTP, con `Authorization: Bearer <acceso de asistente>`. Acepta el protocolo 2026-07-28 y los anteriores desde 2024-11-05.

| Herramienta | Permiso | Uso |
|---|---|---|
| `overview` | Leer | En qué vas y qué sigue |
| `search_library` · `get_work` | Leer | Buscar en lo tuyo y ver una obra |
| `history` · `stats` · `groups` | Leer | Diario, números y agrupaciones |
| `find_titles` | Leer | Buscar en las fuentes externas |
| `add_work` · `log_progress` · `update_work` | Anotar | Agregar, registrar y cambiar estado o notas |
| `music` | Leer | Lo que más oyes y lo último |
| `undo_change` | Anotar | Deshacer un cambio del asistente |

# API

Base: `/api`. JSON en ambos sentidos. Los errores responden `{ "error": "mensaje" }`.

**Acceso.** `Authorization: Bearer <acceso>`. Se crea en Ajustes o con `POST /api/login` y `device`. Las rutas marcadas con * solo funcionan con la sesión de la web.

## Sin acceso

| Ruta | Uso |
|---|---|
| `GET /health` | `{ ok, app, api }` |
| `GET /state` | Si falta crear la cuenta y si hay sesión |
| `GET /credits` | Fuentes de datos |
| `POST /setup` | Crea la única cuenta |
| `POST /login` | `{ username, password, device? }` |
| `POST /hooks/plex?token=` · `/hooks/jellyfin?token=` | Avisos de esos servidores |

## Obras

| Ruta | Uso |
|---|---|
| `GET /home` | En qué vas, próximos, pendientes y lo último |
| `GET /search?q=&kind=` | Busca en tu biblioteca y en las fuentes |
| `GET /library?kind=&status=&q=&tag=&platform=&sort=&offset=` | Biblioteca |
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

`clientId` es opcional. Repetirlo devuelve el registro ya existente con `duplicate: true`.

## Capturas

`POST /captures` recibe lo que detecta la extensión: `{ kind, title, season?, number?, url?, platform?, source? }`. Responde con `status`: `logged`, `duplicate`, `pending` o `ignored`. Lo dudoso se resuelve en `/captures/:id/resolve`.

## Solo con sesión *

`/me/settings`, `/me/password`, `/tokens`, `/import/*`, `/export.json`, `/export.csv`, `/restore`, `/kinds`, `/subscriptions`.

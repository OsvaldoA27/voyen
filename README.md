# Voyen

El registro de todo lo que ves, lees, oyes y juegas. Sabe siempre en qué vas.

Se instala en tu equipo, guarda todo en un solo archivo y no envía tu historial a nadie.

## Empezar

Con Docker:

```sh
docker compose up -d
```

Sin Docker, con Node 22.18 o posterior:

```sh
npm ci
npm run build
npm start
```

Abre http://localhost:4747 y crea tu cuenta. La primera persona que entra queda como dueña.

Para ver la app con datos de ejemplo (usuario `demo`, contraseña `demo-voyen-2026`):

```sh
npm run demo
DATA_DIR=data-demo npm start
```

## Configuración

Todo es opcional y va en `.env` (ver `.env.example`) o en variables de entorno.

| Variable      | Uso                                              | Por defecto                        |
| ------------- | ------------------------------------------------ | ---------------------------------- |
| `PORT`        | Puerto                                           | `4747`                             |
| `HOST`        | Dirección donde escucha                          | `127.0.0.1` (en Docker, `0.0.0.0`) |
| `DATA_DIR`    | Carpeta de datos                                 | `data`                             |
| `TMDB_KEY`    | Títulos en español y dónde ver cada cosa         |                                    |
| `TRUST_PROXY` | `1` si hay un proxy inverso tuyo delante         |                                    |
| `CONTACT`     | Contacto que se envía a Wikipedia y Open Library |                                    |

Para usarlo fuera de casa o instalarlo en el teléfono necesitas HTTPS: ver `docs/06-movil-y-nube.md`.

## Extensión del navegador

1. En Voyen, Ajustes, Conexiones, crea un acceso y copia el código.
2. En Chrome abre `chrome://extensions`, activa el modo de desarrollador y carga la carpeta `extension/`.
3. Abre la extensión, pega la dirección de tu Voyen y el código, y autoriza los sitios que quieras.

## Respaldos

Voyen guarda una copia diaria en `DATA_DIR/backups` y conserva siete. Están en el mismo disco: copia esa carpeta a otro lugar. Desde Ajustes puedes descargar todo y restaurarlo.

## Desarrollo

```sh
npm run dev        # recarga en vivo en http://localhost:4748, usa el servidor del 4747
npm test           # reglas y API
npm run test:live  # fuentes externas reales
npm run build && npm run test:e2e
npm run shots      # capturas de la landing, con obras de dominio público
```

## Documentos

[Análisis](docs/01-analisis.md) · [Producto y plan](docs/02-producto-y-plan.md) · [Arquitectura](docs/03-arquitectura.md) · [Marca y diseño](docs/04-marca-y-diseno.md) · [Validación](docs/05-validacion.md) · [Móvil y nube](docs/06-movil-y-nube.md) · [API](docs/API.md)

## Licencia

[GNU AGPL v3.0](LICENSE) (`AGPL-3.0-only`).

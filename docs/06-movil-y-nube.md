# Móvil y nube

## Recomendación

1. **Hoy: autoalojado y web instalable.** Una sola app para escritorio y teléfono, sin tiendas ni costos.
2. **Después: app Expo para iOS y Android** contra la misma API, si hace falta registrar sin conexión, recibir avisos o compartir desde iPhone.
3. **Opcional: nube.** El modo existe desde la 0.5.0, para dar cuentas a conocidos que no van a instalar nada. El proyecto no opera ninguna.

Operar una nube abierta obliga a pagar servidores, custodiar historiales ajenos y cumplir leyes de datos. Conviene decidirlo cuando haya quien la pida.

## Usarlo hoy desde el teléfono

La instalación como app exige HTTPS fuera de `localhost`. Tres caminos:

- **Tailscale.** Red privada entre tus equipos. No abre nada a internet y `tailscale serve 4747` da HTTPS.
- **Caddy incluido.** `docker compose -f compose.yml -f compose.https.yml up -d --build` responde en `https://localhost`. El navegador avisa hasta que confíes en su certificado. Para internet, pon en `.env` tu `DOMAIN` y `LISTEN=0.0.0.0`: Caddy pide un certificado público solo.
- **Otro proxy inverso tuyo.** Responde que sí a "¿Hay un proxy inverso tuyo delante?" en Ajustes.

## Bases que ya están en el código

| Necesidad de una app | Cómo está resuelta |
|---|---|
| Saber que la dirección es de un Voyen | `GET /api/health` responde `app: "voyen"` y `api: 1` |
| Entrar sin cookies | `POST /api/login` con `device` devuelve un acceso propio, sin cookie |
| Perder el teléfono | Ese acceso aparece en Ajustes y se revoca ahí |
| Registrar sin conexión | Cada registro lleva un `clientId` (UUID) creado en el teléfono. Reenviarlo no duplica |
| Varias personas | Cada perfil es un usuario con sus propios datos ([Perfiles](08-perfiles.md)) |

`api` solo sube cuando un cambio rompe a una app ya instalada.

## Lo que falta para cada paso

**App Expo:** pantallas, cola local de registros, consulta de cambios desde una fecha y publicación en tiendas.

**Nube abierta al público:** recuperación por correo, aviso de privacidad del operador, revisión legal, permiso de las fuentes y repartir cuentas entre varios procesos.

## Modo nube

Un servidor, muchas cuentas que no se conocen entre sí. Cada una es un Voyen completo en su subdominio, con su carpeta y su base. `ana.voyen.ejemplo.org` es de Ana: con sesión abre su app, y sin sesión enseña su página pública si la encendió.

### Ponerlo en marcha

1. Apunta al servidor tu dominio y también `*.tu-dominio`.
2. En `.env`: `DOMAIN=voyen.ejemplo.org` y `LISTEN=0.0.0.0`.
3. Levántalo:

       docker compose -f compose.yml -f compose.cloud.yml up -d --build

Caddy pide un certificado para cada cuenta la primera vez que se abre, y solo si la cuenta existe. Los límites de emisión de Let's Encrypt aplican. Sin `DOMAIN` responde en `https://localhost`, para probarlo.

### Operarlo

Todo desde la terminal, con `docker compose -f compose.yml -f compose.cloud.yml exec voyen node server/cloud/cli.ts` y:

| Orden | Qué hace |
|---|---|
| `invitar [días]` | Da un código de un solo uso, por 7 días si no dices otra cosa. Se usa en `/crear?invitacion=CÓDIGO` |
| `cuentas` | Lista nombre, alta y última visita |
| `clave <cuenta>` | Da una contraseña nueva y cierra las sesiones de quien administra esa cuenta |
| `suspender <cuenta>` · `reanudar <cuenta>` | La deja fuera de línea sin borrar nada |

`CLOUD_MAX` limita cuántas cuentas (200) y `CLOUD_QUOTA_MB` el espacio de cada una (500 MB, sin contar respaldos).

### Qué cambia para cada cuenta

- No hay conexión a Kodi, Komga, Audiobookshelf, GPodder ni Jellyfin por dirección, ni ajustes de servidor. Los avisos que Plex y Jellyfin mandan hacia Voyen sí funcionan.
- Se guardan tres copias diarias en lugar de siete, y los archivos para importar llegan a 50 MB.
- Las tareas de fondo se detienen si nadie abre la cuenta en 30 días, incluidos los avisos de estrenos, y siguen al volver.
- Cerrar la cuenta borra todo en ese momento.

### Límites que conviene saber

- Los datos no van cifrados: quien opera el servidor puede abrirlos. El aviso de privacidad lo dice.
- Es un solo proceso. Una importación enorme de una cuenta hace esperar a las demás.
- TMDB y MangaBaka restringen el uso comercial. Cobrar por el servicio exige su permiso.
- Faltan respaldos fuera del servidor: copia el volumen `nube` a otro lugar.

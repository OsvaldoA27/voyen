# Móvil y nube

## Recomendación

1. **Hoy: autoalojado y web instalable.** Una sola app para escritorio y teléfono, sin tiendas ni costos.
2. **Después: app Expo para iOS y Android** contra la misma API, si hace falta registrar sin conexión, recibir avisos o compartir desde iPhone.
3. **Al final y opcional: nube.** El mismo contenedor, con un archivo de datos por cuenta. Solo si hay personas que lo quieren y no van a instalarlo.

Empezar por la nube obligaría a pagar servidores, custodiar historiales ajenos y cumplir leyes de datos antes de saber si el producto sirve.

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

**Nube:** alta de cuentas y recuperación por correo, un archivo de datos por cuenta, límites de uso, borrado de cuenta, aviso de privacidad del operador y revisar las licencias de las fuentes. TMDB y MangaBaka restringen el uso comercial.

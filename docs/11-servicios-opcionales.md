# Servicios opcionales

Estado: diseño para la 0.6. Nada de esto está construido todavía.

El modelo es el de [Supabase](https://github.com/supabase/supabase/blob/master/docker/.env.example): un mismo código libre, en casa o en la nube, con servicios que se encienden al configurarlos. Sin configurar nada, Voyen sigue igual que hoy: un proceso, un archivo y ninguna cuenta externa.

## Reglas para no romper lo que ya funciona

1. **Apagado es lo normal.** Sin su configuración, la función no aparece en la interfaz ni sale a la red.
2. **La configuración sigue el camino de siempre.** En casa, Ajustes o una variable de entorno, que manda. En la nube, solo quien la opera.
3. **Las migraciones solo agregan.** El correo es una columna opcional. El usuario y la contraseña siguen sirviendo.
4. **La API no cambia de versión.** La extensión y los accesos actuales no se enteran.
5. **Las pruebas de hoy corren sin ningún servicio configurado,** y cada servicio agrega las suyas aparte.

## Correo

| Tema | Decisión |
|---|---|
| Envío | SMTP estándar con `nodemailer` (MIT-0, sin dependencias). Sirve con cualquier proveedor y no ata a ninguno |
| Configuración | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, y un botón para enviar una prueba |
| Para qué | Recuperar la contraseña, mandar invitaciones y los estrenos del día |
| Recuperación | Código al azar guardado como hash, de un solo uso y con vencimiento. Misma respuesta y mismo tiempo exista o no la cuenta. Límite por cuenta y por IP. Al cambiarla se cierran las sesiones y no se entra solo |
| Dirección del enlace | Sale de la dirección pública o del dominio de la nube, nunca de la cabecera `Host` |
| Un correo sin confirmar | No sirve para recuperar la cuenta |

La recuperación sigue la [guía de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Para llegar a Gmail, el dominio que envía necesita SPF o DKIM y conexión TLS; con volumen, también DMARC ([requisitos de Google](https://support.google.com/a/answer/81126)). Por eso conviene un proveedor de correo y no un servidor propio.

## Registro abierto en la nube

`CLOUD_SIGNUP=invite` (como hoy) u `open`. Abierto exige correo configurado: la cuenta se crea al confirmar la dirección, no antes, para que nadie llene el servidor de cuentas vacías. Si falta el correo, no arranca en modo abierto y lo dice.

## Respaldo fuera del servidor

[Litestream](https://litestream.io/guides/directory-watcher/) como contenedor aparte (`compose.backup.yml`), hacia cualquier almacenamiento compatible con S3. Copia los cambios de forma continua y detecta cuentas nuevas sin reiniciar. Voyen no necesita código nuevo, y ya usa el modo WAL y la espera de 5 segundos que [Litestream pide](https://litestream.io/tips/).

- Las portadas no se copian: se vuelven a descargar. Las que llegaron de un servidor propio, sin dirección de origen, sí se perderían.
- **Litestream no borra del almacenamiento lo de una base eliminada.** Hoy cerrar una cuenta borra sus copias en el momento. Con respaldo externo hay que borrar también su carpeta remota, o decir en el aviso de privacidad cuántos días se conserva. Es condición para publicarlo.
- Un respaldo que no se ha restaurado no cuenta: la prueba incluye recuperar una base desde cero.

## Entrar con otra cuenta

OpenID Connect genérico en vez de un botón por empresa. Con una sola pieza funcionan Google y los servidores propios como Authentik, Authelia o Keycloak, que es lo que usa quien se autoaloja. GitHub no lo ofrece para iniciar sesión de personas y pediría código aparte: queda fuera por ahora.

- La identidad es el emisor más su `sub`. [Google advierte](https://developers.google.com/identity/openid-connect/openid-connect) que el correo no sirve como identificador único.
- Vincular una cuenta que ya existe exige haber entrado en ella. Coincidir en el correo no basta: permitiría tomar la de otra persona.
- Google [no acepta comodines](https://workos.com/blog/google-oauths-strict-redirect-uri-matching) en la dirección de regreso. En la nube hay una sola, en el dominio de entrada, que pasa a la cuenta un código de un solo uso y de segundos de vida.
- La contraseña no se quita.

## Crecer

Cada cuenta ya es una carpeta. Cuando un proceso no alcance, el directorio de cuentas dirá en qué servidor vive cada una y el proxy repartirá por subdominio. No obliga a cambiar de base de datos ni a reescribir la app. No se construye hasta que haga falta.

## Orden

| Paso | Qué | Se acepta cuando |
|---|---|---|
| 1 | Correo y recuperar contraseña | Recorrido completo contra un servidor SMTP de prueba, en casa y en la nube. Sin configurarlo, nada cambia |
| 2 | Respaldo externo | Se restaura una cuenta desde un almacenamiento S3 local y cerrar una cuenta borra también su copia |
| 3 | Registro abierto | Sin confirmar el correo no se crea nada en disco |
| 4 | OpenID Connect | Pasa contra un proveedor real propio, y un correo igual no toma una cuenta ajena |

## Lo que no se adopta

- **Postgres.** Un archivo por cuenta ya separa los datos y no pide otro servicio.
- **Un sistema de cuentas externo** (Supabase Auth, better-auth). Voyen ya tiene sesiones, perfiles, PIN y accesos; cambiarlos rompería a quien ya lo usa para ganar lo mismo.
- **Panel de operación y cobros.** Lo primero es otra puerta que cuidar. Lo segundo exige permiso de TMDB y MangaBaka.

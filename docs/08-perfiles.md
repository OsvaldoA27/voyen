# Perfiles para la familia

Construido en la versión 0.2.0. Una casa instala Voyen una vez y cada persona lleva su propio registro. Con un solo perfil no aparece nada de esto.

## Cómo se usa

1. Quien instala administra y crea perfiles en Ajustes, Perfil: nombre, color y PIN opcional.
2. En la tele o la tableta de la sala, quien administra entra con su contraseña y marca "Este es un equipo de la casa". Desde entonces, al abrir aparece "¿Quién eres?".
3. En un dispositivo personal cada quien entra con su usuario y contraseña, y esa pantalla no sale.
4. El perfil activo se ve siempre en el menú, y desde ahí se cambia.

## Tipos de perfil

| | Administrador | Miembro | Infantil |
|---|---|---|---|
| Su biblioteca, diario, números y listas | Sí | Sí | Sí |
| Conexiones, importar, exportar y enlaces públicos | Sí | Sí | No |
| Perfiles, servidor y reparto de Plex y Jellyfin | Sí | No | No |
| Entrar desde un equipo de la casa | Con PIN o contraseña, siempre | PIN opcional | PIN opcional |
| Entrar desde otro lugar | Con contraseña | Con contraseña, si la tiene | No |

El perfil infantil quita ajustes y enlaces públicos. **No filtra por edad:** los catálogos no dan una clasificación confiable y prometerlo sería falso.

## Lo que se hace en conjunto

- **¿Qué vemos hoy?** Cruza los pendientes de quienes van a ver, por tipo, tiempo y plataforma, y puede elegir por ustedes.
- **Lo vimos juntos.** Un registro se anota en varios diarios a la vez. Cada persona puede borrar el suyo; solo quien lo anotó puede deshacerlo para todos, recién hecho.
- **Recomendar en casa.** Llega como aviso y la otra persona la acepta o no.
- **Plex y Jellyfin.** Una sola conexión reparte según el usuario que vio.

## Privacidad

- Cada quien ve lo suyo. Quien administra tampoco ve el historial de otros desde la app.
- Prestar los pendientes para elegir en grupo empieza apagado. Que otros anoten en tu diario lo que vieron juntos empieza encendido y se apaga en Ajustes.
- El PIN evita entrar por error o curiosidad. No es una contraseña: solo funciona en equipos de la casa y se bloquea tras varios intentos.
- Quien tiene acceso al servidor puede abrir el archivo de datos.

## Lo que no conviene

- **Un servidor por persona.** Multiplica respaldos y no permite nada en conjunto.
- **Muchos hogares en una instalación.** Para eso está el [modo nube](06-movil-y-nube.md), con un archivo de datos por cuenta. El límite es de 20 perfiles.

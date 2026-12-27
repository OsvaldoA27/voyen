# Perfiles para la familia

Propuesta. Nada de esto está construido.

## Conclusión

Vale la pena y es viable. Una casa instala Voyen una vez y cada persona lleva su propio registro. La base ya separa los datos por persona; falta la pantalla de perfiles, los permisos y arreglar lo que hoy es común a todos.

## Cómo se usa

1. Quien instala es administrador y crea perfiles: nombre, color o imagen, y PIN opcional.
2. En la tele o la tableta de la sala, alguien entra con su contraseña y marca "Equipo de la casa". Desde entonces, al abrir aparece "¿Quién eres?" con los perfiles.
3. En un teléfono personal se elige "Recordar mi perfil" y esa pantalla no vuelve a salir.
4. El perfil activo se ve siempre en el menú, y desde ahí se cambia.

Con un solo perfil no aparece nada de esto: la app sigue igual que hoy.

## Tipos de perfil

| | Administrador | Miembro | Infantil |
|---|---|---|---|
| Su biblioteca, diario y números | Sí | Sí | Sí |
| Sus conexiones, importar y exportar | Sí | Sí | No |
| Crear enlaces públicos | Sí | Sí | No |
| Perfiles, servidor y respaldo | Sí | No | No |
| Entrar desde fuera de los equipos de la casa | Con contraseña | Con contraseña, si la tiene | No |

El perfil infantil quita ajustes y enlaces públicos. **No filtra por edad:** los catálogos no dan una clasificación completa y confiable, y prometerlo sería falso.

## Privacidad entre perfiles

- Cada quien ve lo suyo. El administrador tampoco ve el historial de otros desde la app.
- Cada persona decide si comparte con la casa sus pendientes, lo que ve o nada. Empieza en nada.
- El PIN evita entrar por error o por curiosidad. No es una contraseña: solo funciona en equipos de la casa y se bloquea tras varios intentos.
- Quien administra el servidor puede abrir el archivo de datos. La app debe decirlo.

## Lo que aporta tenerlo junto

1. **¿Qué vemos hoy?** Lo que está pendiente para todos los que van a ver, por duración y plataforma.
2. **Lo vimos juntos.** Un registro se anota en varios perfiles a la vez y llena "con quién" solo. Cada persona puede deshacer el suyo.
3. **Pasar a alguien.** Mandar una obra a los pendientes de otro perfil, que la acepta o no.
4. **Plex y Jellyfin para todos.** Una sola conexión reparte según el usuario que vio.
5. **Suscripciones de la casa.** El costo por hora se calcula con el uso de todos.

## Factibilidad

Ya está resuelto: biblioteca, historial, calificaciones, notas, bandeja, suscripciones, accesos, avisos, calendario y asistente se guardan por persona.

| Falta | Por qué importa |
|---|---|
| Correcciones por persona | Título, portada, total y tipo son comunes: si alguien los cambia, cambian para todos |
| Unir sin afectar a otros | Unir dos fichas borra la original, y con ella el historial de quien también la tenía |
| Permiso de administrador | Cualquier sesión puede cambiar la configuración del servidor |
| Tipos propios | Son comunes y no tienen dueño: decidir quién los borra |
| Alta de más personas | Solo existe la del primer dueño |
| Limpiar al cambiar | La copia para usar sin conexión debe separarse por perfil, o uno vería lo del anterior |
| Plex y Jellyfin | El acceso apunta a una sola persona; hay que relacionar sus usuarios con los perfiles |

Los dos primeros son obligatorios: sin ellos, una persona puede dañar los datos de otra.

## Diseño técnico

**Un perfil es un usuario, no una subdivisión de una cuenta.** Así se aprovecha el `user_id` que ya llevan las tablas, y un hijo que crece recibe contraseña o se lleva su biblioteca sin migrar nada.

    users     + role ('admin' | 'member' | 'child'), pin_hash, color, avatar
                password_hash pasa a ser opcional
    sessions  + shared (equipo de la casa)
    entries   + overrides (correcciones propias sobre la ficha común)

- `GET /api/profiles` lista nombre y color, y solo responde a un equipo de la casa. Un desconocido no puede saber quién vive ahí.
- `POST /api/profiles/:id/enter` valida el PIN y cambia el identificador de la sesión.
- Los permisos se comprueban en el servidor. Ocultar un botón no es un permiso.
- Los datos del catálogo y las portadas se siguen guardando una vez para todos.
- La migración convierte al dueño actual en administrador y no toca su biblioteca.

## Orden

1. **Aislar.** Correcciones propias, unión segura y permiso de administrador, con pruebas de dos personas sobre la misma obra. No cambia nada a la vista.
2. **Perfiles.** Alta, pantalla de inicio, PIN, cambio y equipos de la casa.
3. **Juntos.** Lo vimos juntos, ¿qué vemos hoy? y pasar a alguien.
4. **Conexiones.** Reparto de Plex y Jellyfin.

Va antes que [compartir hacia fuera](07-compartir.md): resuelve uno de sus requisitos y dentro de casa no hace falta publicar el servidor.

## Lo que no conviene

- **Un servidor por persona.** Funciona hoy, pero multiplica respaldos y actualizaciones, y no permite nada en conjunto.
- **Perfiles sin contraseña abiertos a internet.** Cualquiera con la dirección entraría.
- **Muchos hogares en una instalación.** Eso ya es la nube, y pide un archivo de datos por cuenta.

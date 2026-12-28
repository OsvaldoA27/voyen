# Decisiones

Registro corto: qué se decidió, por qué y qué la haría cambiar. Las del arranque están en [Producto y plan](02-producto-y-plan.md). Se agregan al final y no se renumeran; el código las cita como D1, D2, etc.

| # | Decisión | Motivo | Se revisa si |
|---|---|---|---|
| D1 | Cada persona tiene su propia ficha de cada obra | Corregir, unir o borrar no puede tocar lo de otra persona. Una ficha común con correcciones encima exigía cuidar cada consulta | El tamaño del archivo molesta. Hoy una ficha pesa menos de 2 KB |
| D2 | Un perfil es un usuario, no una parte de una cuenta | Aprovecha el `user_id` de todas las tablas. Un hijo que crece recibe contraseña sin migrar nada | No se prevé |
| D3 | El equipo de la casa es una sesión que puede no tener persona | "¿Quién eres?" no revela nada a un desconocido, y cambiar de perfil renueva la sesión | No se prevé |
| D4 | El PIN solo sirve en equipos de la casa. Quien administra siempre necesita PIN o contraseña | Sin eso, cualquiera en la sala controla el servidor | No se prevé |
| D5 | Los tipos propios son comunes a la casa y solo se borran si nadie los usa | Duplicarlos por persona rompe "¿Qué vemos hoy?" | Alguien pide tipos privados |
| D6 | Las rutas nuevas van en `server/routes/`, una por tema, y reciben sus dependencias | `app.ts` ya era grande. Agregar una función no obliga a tocarlo | No se prevé |
| D7 | Lo público se arma campo por campo contra un esquema | Un dato nuevo no se publica por olvido | No se prevé |
| D8 | Recibir nunca agrega al abrir, y no se leen direcciones privadas | Un enlace no debe escribir en tu biblioteca ni explorar tu red. Si el otro Voyen es local, se usa el archivo | No se prevé |
| D9 | "Lo vimos juntos" crea un registro por persona, con una clave común | Cada quien es dueño del suyo. Repetir el envío no duplica | No se prevé |
| D10 | Solo la conexión de Plex o Jellyfin de quien administra reparte entre perfiles | Un acceso de otra persona no debe escribir en diarios ajenos | No se prevé |
| D11 | Abrir una segunda pestaña no pregunta quién eres; abrir de cero, sí | Preguntar en cada pestaña cansa y se acaba apagando | No se prevé |
| D12 | Cada petición dice qué perfil cree estar usando, y el servidor rechaza si cambió | Una pestaña vieja anotaría en el diario de otra persona | No se prevé |
| D13 | Las consultas compartidas de la web se definen una vez, en `web/lib/session.ts` | Dos definiciones de la misma consulta hacían fallar el refresco al guardar | No se prevé |
| D14 | El historial de Jellyfin se lee con una clave que se usa una vez, solo por quien administra | Llega a la red local, así que no puede pedirlo cualquiera. Guardar la clave no aporta | Se pide sincronización continua |
| D15 | Lo importado de Jellyfin usa la misma clave que el aviso en vivo | Importar después de haber conectado no duplica | No se prevé |
| D16 | Sin filtro por edad en el perfil infantil | Los catálogos no dan una clasificación confiable | Una fuente libre la ofrece |
| D17 | Las casillas cambian al instante y regresan si el servidor falla | Esperar la respuesta parecía que no habían funcionado | No se prevé |
| D18 | Borrar una obra o una lista borra sus enlaces, desde la propia base | SQLite reutiliza números. Un disparador lo cubre venga de donde venga el borrado | No se prevé |
| D19 | Un enlace público no lleva direcciones de podcasts ni portadas con parámetros | Pueden contener claves. Quien recibe un podcast lo enlaza a mano | Se distingue un canal público de uno privado |
| D20 | Deshacer un registro conjunto lo quita de todos solo si lo anotaste tú, en los primeros 10 minutos | Después cada registro es de su dueño | No se prevé |
| D21 | Las guías se declaran en un solo archivo y cada pantalla pone su `<Tour>` | Agregar la de un módulo no toca el mecanismo. Se abren solas solo en Inicio y en la ficha de obra: interrumpir en cada pantalla cansa. Las demás se piden en el menú de cuenta | No se prevé |
| D22 | Los primeros pasos se marcan con datos reales y desaparecen al mes | Una casilla que se marca a mano no dice si funcionó | No se prevé |
| D23 | "Mantener la sesión iniciada" en lugar de recordar la contraseña | La contraseña la guarda el gestor del navegador, que la cifra. Voyen nunca la escribe en el equipo | No se prevé |
| D24 | La música va aparte de las obras | Una canción se oye cientos de veces y no tiene avance. Como fichas llenarían la biblioteca y los números | No se prevé |
| D25 | No se usa la API de Spotify. Se lee tu archivo de datos o lo que envía tu reproductor | Sus condiciones prohíben sacar métricas de lo escuchado y pasarlo a una IA, y limita a 5 personas con dueño Premium. Tu exportación es tuya | Cambian sus condiciones |
| D26 | Voyen habla el idioma de ListenBrainz para recibir | Es abierto y ya lo entienden decenas de reproductores. Hacer uno propio obligaba a escribir un complemento por app | No se prevé |
| D27 | La misma canción de dos fuentes a menos de 10 minutos cuenta una vez | Un servicio anota al empezar y otro al acabar. De la misma fuente sí cuenta: es alguien repitiéndola | Alguien reporta pérdidas |
| D28 | Cada servicio conectado es un archivo en `server/links/` y todos se leen cada 15 minutos | Agregar uno no toca rutas, tareas ni pantallas | No se prevé |
| D29 | Todo cambio llega a `master` por solicitud, con verificación obligatoria y sin excepción para quien administra | El repositorio es público. Cero aprobaciones porque hoy hay una sola persona | Se suma otra persona: se exige una aprobación |
| D30 | El audiolibro es un tipo aparte del libro y avanza por minuto | Una página y un minuto no se convierten entre sí sin inventar | No se prevé |
| D31 | Un tomo leído en Komga no mueve el avance de un manga que ya sigues | Voyen cuenta manga por capítulos, y el tomo 3 no es el capítulo 3. Si no lo seguías, se lleva como cómic, por número | Una fuente libre da qué capítulos trae cada tomo |
| D32 | Una acción en lote se aplica completa o no se aplica | La mitad hecha no se nota y no se puede revisar a mano | No se prevé |
| D33 | La hoja CSV se adivina y se enseña antes de importar | Cada servicio nombra distinto sus columnas. Un lector por servicio no termina nunca | Un formato necesita reglas que no caben en una tabla de nombres |
| D34 | El total de otra edición se adapta si viene de una fuente, y se rechaza si se escribe a mano | Una sincronización no puede preguntar. Una persona sí puede corregir su error | No se prevé |
| D35 | La extensión lee la lista de episodios por el texto visible, no por las clases del sitio | Las clases cambian seguido y no se pueden vigilar: esos sitios bloquean navegadores automáticos | Un sitio no muestra el dato como texto |
| D36 | Lo que un sitio marca como visto se anota sin fecha y solo cuando se pulsa el botón | No se sabe cuándo se vio, y ponerle hoy falsearía los números del día | No se prevé |
| D37 | La lista de la serie se recuerda en la pestaña, en `sessionStorage` | Es dato del propio sitio, no sale de ahí y se borra al cerrar la pestaña | No se prevé |
| D38 | Las plataformas conocidas se autorizan juntas. No se pide "todos los sitios" | Un permiso total leería también el banco y el correo | No se prevé |
| D39 | A Jellyfin se le marca lo visto, nunca se le desmarca, y lo que desmarques allá se respeta | Es el servidor de otra app: un error de Voyen no debe borrar ahí. Dos obras posibles es duda, y no se toca ninguna | No se prevé |
| D40 | En Kodi cuenta el número de reproducciones, no la fecha | La fecha cambia al abrir de nuevo un episodio aunque no se termine | No se prevé |
| D41 | Kodi, GPodder y Audiobookshelf releen 14 días en cada lectura y recuerdan lo ya leído | El teléfono entrega tarde, y oPodSync filtra por cuándo se oyó y no por cuándo se subió. Sin la memoria, lo borrado del diario volvería | No se prevé |
| D42 | El servidor se agrupa por tema, no por tipo de archivo | Quien toca los importadores encuentra todo junto. Carpetas como `services` o `utils` juntan cosas sin relación. En la raíz solo quedan los puntos de entrada | No se prevé |
| D43 | De Steam, lo jugado antes de conectar entra sin fecha y descontando lo ya anotado; lo que nunca se jugó no se agrega | Steam solo da el total por juego. Ponerle la fecha del último día metería cientos de horas en una tarde, y una biblioteca de ofertas llenaría los pendientes | Si Steam entrega las sesiones |
| D44 | El servicio donde abrir los episodios se elige una vez por ficha, no en cada renglón. Primero va donde la vienes viendo | Un menú por episodio repetiría la misma pregunta. El enlace exacto solo se ofrece si alguien ya abrió ese episodio ahí: ninguna fuente libre los da | Cumplido en la 0.4.0 (D45) |
| D45 | La extensión guarda la dirección de los episodios solo de obras que ya tienes | Guardar todo lo que se visita sería un historial de navegación. Con esto Voyen abre el episodio exacto aunque nunca lo hayas abierto | No se prevé |
| D46 | De Stremio se guarda la sesión, no la contraseña. La primera lectura entra sin fecha, salvo lo último visto | Stremio solo da la fecha del último video. La sesión se cierra al desconectar | Si Stremio entrega la fecha de cada episodio |
| D47 | Calificar pide pulsar Guardar | Con teclado se pasa por todas las estrellas antes de llegar a la propia | No se prevé |
| D48 | Los géneros se unifican en una tabla propia, y se dice de cuántas obras se conocen | Cada fuente los nombra distinto y en su idioma. Un porcentaje sin decir su base engaña | No se prevé |
| D49 | En Netflix, un nombre es serie si lo dice el texto o si tres títulos que empiezan igual se vieron en cuatro días. La persona corrige antes de importar | Netflix entrega un solo texto y no dice el tipo. Una saga de cine también se repite, pero no a ese ritmo | Netflix agrega el tipo a su archivo |
| D50 | Lo mal clasificado antes se ofrece reparar, no se cambia solo, y se respalda primero | Es el diario de una persona. Solo se tocan fichas que vienen de Netflix y que ninguna fuente reconoció | No se prevé |
| D51 | Un nombre con varias obras posibles no se enlaza solo | Hay cuatro "Super 8". Una ficha equivocada es peor que una vacía, y a mano toma un toque | No se prevé |
| D52 | La página pública nace apagada y se arma con una lista permitida, apartado por apartado | Lo que no se nombra no sale. Un campo nuevo en la base no se publica por descuido | No se prevé |
| D53 | La reseña y las notas son campos distintos | Quien escribió una nota creyendo que era privada no debe verla publicada | No se prevé |
| D54 | Seguir es leer la página del otro cada hora. No hay solicitud, aviso ni contador de seguidores | Funciona entre servidores sin cuenta central ni moderación. Un contador convierte un diario en una competencia | La comunidad pide ActivityPub y alguien lo mantiene |
| D55 | No hay comentarios ni muro | Obligan a moderar contenido ajeno, y el producto es un registro personal | No se prevé |
| D56 | Coincidir es media estrella o menos, y se dice sobre cuántas obras. No hay un porcentaje de afinidad | Un 90% sobre tres obras no significa nada y se ve como un dato serio | No se prevé |
| D57 | Si alguien apaga su página, la copia de quien lo sigue se vacía en la siguiente lectura. Si solo no contesta, se conserva | Apagar es dejar de querer enseñarlo. Un servidor caído no lo es | No se prevé |
| D58 | El puerto público es otra aplicación, sin las rutas privadas, y no un filtro sobre la misma | Un filtro olvidado enseña de más. Lo que no está no se puede alcanzar | No se prevé |
| D59 | La nube es el mismo código con una base, una carpeta y un subdominio por cuenta | Una consulta mal escrita no puede enseñar datos de otra cuenta, porque no están ahí. El navegador separa cookies y permisos por subdominio | Más cuentas de las que caben con la base abierta (200 por proceso) |
| D60 | En la nube se entra por invitación, sin correo ni panel de administración | Sin correo no hay altas abiertas que sostener. Quien opera usa la terminal: un panel sería otra puerta que cuidar | Alguien opera una nube abierta al público |
| D61 | En la nube no hay conexiones a servidores de la casa | Para la nube, la red local es la del servidor. Permitirlo dejaría explorarla | No se prevé |
| D62 | Una cuenta cerrada se borra en el momento, con sus copias, y su nombre no se vuelve a dar | Quien seguía a esa persona no debe acabar leyendo a otra | No se prevé |
| D63 | Voyen no cobra ni opera una nube propia por ahora | TMDB y MangaBaka limitan el uso comercial, y custodiar historiales ajenos trae obligaciones legales. El modo queda listo y probado | Hay personas que lo piden y permiso escrito de las fuentes |
| D64 | Todo lo que llega de fuera tiene un tope de tamaño y de tiempo: páginas que se siguen, RSS, portadas y filas de espera | En la nube todas las cuentas comparten el proceso. La revisión de la 0.5 mostró que una sola podía detenerlo | No se prevé |
| D65 | De una imagen se mira cómo empieza el archivo, no lo que dice el servidor. SVG no entra | Un SVG de 24 KB con nombre de PNG ocupaba los hilos por minutos y nadie podía entrar | No se prevé |
| D66 | Un enlace a una sola obra sigue abierto aunque se oculte | Se hizo a propósito para esa obra. Se quita en Ajustes | Alguien lo espera de otra forma |

## Cómo agregar algo

| Quiero agregar | Dónde |
|---|---|
| Una fuente de datos | Un archivo en `server/sources/providers/`, su línea en `PROVIDERS` (`server/sources/providers.ts`) y una prueba en `test/live` |
| Un formato para importar | Su lector en `server/transfer/formats/`, su línea en `READERS` (`server/transfer/importers.ts`), y su ayuda en `ImportSection.tsx` |
| Un tema de la API | Un archivo en `server/routes/` con sus reglas aparte, sin HTTP |
| Un cambio en la base | Una migración al final de la lista en `server/core/db.ts`. Nunca se edita una anterior |
| Una plataforma al permiso conjunto | Su dirección en `extension/sites.js` |
| Un sitio que la extensión no reconoce | Una regla en `extension/detect.js` y un caso en `test/extension/detect.test.ts` |
| Una herramienta del asistente | `server/assistant/mcp.ts`, con su permiso y su forma de deshacer |
| Una columna que la hoja CSV no reconoce | Su nombre en `NAMES`, `KINDS` o `STATUS` de `server/transfer/sheet.ts` |
| Un servicio que se lee solo | Un archivo en `server/links/`, su entrada en `SERVICES` y cómo se presenta en `LinksSection.tsx` |
| Un apartado de la página pública | Su nombre en `SECTIONS` y su lectura en `server/social/profile.ts`, el interruptor en `PublicPageSection.tsx` y cómo se ve en `web/pages/public.tsx` |
| Estado en memoria del servidor | Con `perDb` de `server/core/db.ts`: en la nube hay varias bases en el mismo proceso |
| Una guía | Sus pasos en `web/lib/guides.ts`, `data-guide` en lo que señala y `<Tour id="..." />` en la pantalla |
| Una pantalla | `web/pages/`, cargada aparte, más la ruta en `Shell.tsx` y en la prueba de accesibilidad |

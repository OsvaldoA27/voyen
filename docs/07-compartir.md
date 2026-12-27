# Compartir

Propuesta. Nada de esto está construido.

## Qué resuelve

Pasar de "te recomiendo esto" a tenerlo en tu lista en un toque, aunque cada quien use su propio servidor. No es una red social: no hay muro, contadores de seguidores ni mensajes.

## Qué se comparte

| Enlace | Para qué | Qué enseña |
|---|---|---|
| Una obra | "Tienes que ver esto" | Portada, tu calificación y una frase, si la escribes |
| Una lista | "10 películas para empezar con Kurosawa" | Las obras en tu orden, con un comentario opcional en cada una |
| Tu año | Diciembre | Horas, favoritas y mapa del año |
| Perfil | Quien quiera una página fija | Solo las secciones que actives |

## Direcciones

    https://tu-voyen/c/kurosawa-para-empezar-7Kq2mX9fTb4Z
    https://tu-voyen/c/kurosawa-para-empezar-7Kq2mX9fTb4Z.json

La parte legible es decorativa. El código al azar es la llave: no se adivina ni deja recorrer lo de otros. Cada enlace se puede revocar y vencer. La versión `.json` es la que lee otro Voyen. Al pegarlo en WhatsApp o Discord aparece una tarjeta con portada y título.

## Qué puede hacer quien lo recibe

| Quién | Acciones |
|---|---|
| No usa Voyen | Ver la página completa sin cuenta, abrir dónde verlo y descargar la lista |
| Usa Voyen | Pendiente, Ya la vi, Agregar a una lista, Agregar todas. Lo que ya tiene sale marcado |

"Ya la vi" anota sin fecha, porque inventarla ensuciaría las estadísticas.

## Cómo llega a tu Voyen

1. **Web.** "Agregar a mi Voyen" pide la dirección de tu servidor una vez por sitio y te lleva a `https://tu-voyen/recibir?de=<enlace>`. Ahí ves la lista y confirmas.
2. **Extensión.** Ya sabe cuál es tu servidor. Reconoce el enlace y ofrece las acciones sin preguntar nada.
3. **Teléfono.** El menú "Compartir a Voyen", que ya existe, acepta estos enlaces.

La web es la base y la extensión el atajo. Al revés dejaría fuera a los teléfonos y a quien no la instala.

Abrir `/recibir` nunca agrega nada por sí solo. Las obras viajan con su identificador de catálogo (TMDB, TVmaze, Wikidata), así que no se confunden por el título ni el idioma.

## Privacidad

- Todo es privado hasta crear un enlace, y antes de crearlo se ve la página exacta que verán los demás.
- Nunca salen notas privadas, con quién lo viste, dispositivo, horas exactas ni enlaces para seguir.
- Las páginas no se indexan en buscadores, salvo que lo actives en tu perfil.
- Lo recibido se trata como texto ajeno: con límite de tamaño, sin HTML y sin acceso a direcciones privadas.

## Límite que hay que decir

Si tu servidor solo existe en tu casa o en Tailscale, nadie más puede abrir el enlace. Opciones: publicar solo la ruta `/c/` en el proxy, o descargar la lista como archivo y mandarla. La app debe avisarlo al crear el enlace.

## Lo que falta antes

- **Listas propias con orden.** Hoy hay etiquetas y sagas, no listas.
- **Fichas por persona, si varias cuentas comparten servidor.** Hoy la ficha es común: que alguien cambie el título lo cambia para todos, y unir dos fichas borra la de los demás. Entre servidores distintos no pasa.

## Orden

1. Listas propias, enlace público de obra y lista, tarjeta de vista previa y revocación.
2. `/recibir`, acciones de un toque y extensión.
3. Tu año para compartir.
4. Seguir a alguien: tu Voyen consulta su enlace y te dice qué agregó. Con eso se obtiene "qué ven mis amigos" sin servidor central.
5. ActivityPub solo si hay comunidad que lo pida. Es lo que usan NeoDB y BookWyrm, y obliga a moderar, atender bloqueos y mantener compatibilidad con otras apps.

## Otras ideas, por valor

1. **¿Qué vemos hoy?** Dos o más pendientes cruzados: lo que todos quieren ver, filtrado por plataforma y duración.
2. **Ver con alguien.** Avance compartido por obra, con aviso si uno se adelanta.
3. **Comentarios sin spoilers.** Se muestran al llegar a ese episodio o capítulo.
4. **Recomendado por.** Guardar quién te lo pasó y ver con quién aciertas.
5. **Se va de tu plataforma.** Aviso si un pendiente deja un servicio que pagas. Depende de TMDB, que no da fecha de salida: solo se sabría cuando ya no está.

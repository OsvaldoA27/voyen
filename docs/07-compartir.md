# Compartir

Construido en la versión 0.2.0. Pasa de "te recomiendo esto" a tenerlo en tu lista en un toque, aunque cada quien use su propio servidor. No es una red social: no hay muro, seguidores ni mensajes.

## Qué se comparte

| Enlace | Qué enseña |
|---|---|
| Una obra | Portada, resumen, tu calificación y una frase |
| Una lista | Las obras en tu orden, con un comentario opcional en cada una |
| Tu año | Horas, terminadas, tipos, mejor calificadas y mapa del año |

Al crearlo decides si aparecen tu nombre y tus calificaciones, y cuándo vence. En Ajustes, Tus datos, está la lista de lo que compartes y ahí se apaga.

## Direcciones

    https://tu-voyen/c/kurosawa-para-empezar-0123456789abcdef01234567
    https://tu-voyen/api/public/0123456789abcdef01234567

La parte legible es decorativa. Los 24 caracteres finales son la llave: 96 bits al azar que no se adivinan ni dejan recorrer lo de otros. La segunda dirección es la que lee otro Voyen. Al pegar la primera en un chat aparece una tarjeta con portada y título.

## Qué puede hacer quien lo recibe

| Quién | Acciones |
|---|---|
| No usa Voyen | Ver la página sin cuenta y descargar la lista |
| Usa Voyen | Revisar, quitar lo que no quiera y dejarlo pendiente, marcarlo como visto o guardarlo como lista. Lo que ya tiene sale marcado |

"Ya lo vi" anota sin fecha, porque inventarla ensuciaría las estadísticas.

## Cómo llega a tu Voyen

1. **Web.** "Agregar a mi Voyen" pregunta la dirección de tu servidor una vez y te lleva a `/recibir?de=<enlace>`.
2. **Buscador de Voyen.** Pegar el enlace ahí hace lo mismo.
3. **Extensión.** Sobre un enlace compartido muestra "Abrir en mi Voyen".
4. **Teléfono.** El menú "Compartir a Voyen" acepta estos enlaces.
5. **Archivo.** Si el servidor de quien comparte no se ve desde internet, se descarga la lista y se sube en `/recibir`.

Abrir `/recibir` nunca agrega nada por sí solo.

## Privacidad

- La respuesta se arma campo por campo. Lo que no está en la lista permitida no sale: notas privadas, con quién, dispositivo, horas y enlaces para seguir.
- Se pide a los buscadores que no indexen las páginas.
- Lo recibido es texto ajeno: tamaño limitado, validado, sin HTML y sin acceso a direcciones privadas.

## Límite

Si tu servidor solo existe en tu casa o en Tailscale, nadie más puede abrir el enlace. La app lo avisa. Se resuelve publicando solo `/c/`, `/api/public/` y los archivos de la web en el proxy, o mandando el archivo.

## Después, si la comunidad lo pide

1. **Seguir una lista:** tu Voyen consulta el enlace y te dice qué se agregó.
2. **Comentarios sin spoilers,** visibles al llegar a ese episodio.
3. **ActivityPub.** Lo usan NeoDB y BookWyrm. Obliga a moderar y a mantener compatibilidad con otras apps.

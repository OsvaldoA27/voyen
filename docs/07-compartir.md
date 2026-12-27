# Compartir

Enlaces desde la versión 0.2.0; página pública y seguir a otros desde la 0.5.0. Pasa de "te recomiendo esto" a tenerlo en tu lista en un toque, aunque cada quien use su propio servidor. No es una red social: no hay muro, contador de seguidores ni mensajes.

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

## Tu página pública

`https://tu-voyen/u/ana`. Se enciende en Ajustes, Perfil. Lleva tu nombre, una presentación, hasta diez enlaces a otros sitios y los apartados que elijas:

| Apartado | De inicio |
|---|---|
| Favoritas, en curso y reseñas | Encendido |
| Calificaciones, historial por día, pendientes, listas y números del año | Apagado |

- **Reseña y nota son distintas.** La nota nunca sale. La reseña se escribe en la ficha y puede avisar que tiene spoilers: entonces no se lee sin pedirlo, ni viaja en el canal Atom.
- **Ocultar una obra** la quita de todos los apartados, de tus listas compartidas y de los números del año, sin dejar rastro de su tipo ni de sus minutos. Un enlace que hiciste solo para esa obra sigue abierto hasta que lo quites en Ajustes.
- Las listas salen una por una, no todas de golpe.
- A los buscadores se les pide no mostrarla, salvo que lo permitas.
- Un perfil infantil no puede tener página.

## Seguir a alguien

En Gente se pega la dirección de su página, o se pulsa "Seguir en mi Voyen" desde ella. Tu Voyen la lee cada hora y guarda una copia. La otra persona no recibe aviso.

- **Novedades:** sus reseñas y lo que anotó, si publica su historial.
- **Comparar:** en cuántas obras coinciden de las que calificaron los dos, lo que le gustó y no has visto, lo que ambos tienen pendiente y en qué no coinciden. Hace falta que publique sus calificaciones.
- Hay un límite: 3 MB por página, 3000 obras y 40 MB entre todas las que sigues. Una página con más obras enseña las primeras 3000.
- Si apaga su página, tu copia se vacía en la siguiente lectura.
- Solo quien administra puede seguir una dirección de una red privada.

Quien no usa Voyen puede leer el canal Atom: `/api/public/u/ana/feed.xml`.

## Abrirla a internet

Si tu servidor solo existe en tu casa o en Tailscale, nadie más puede abrir tus enlaces. La app lo avisa. Lo recomendable no es exponer todo Voyen, sino el puerto público:

    docker compose -f compose.yml -f compose.public.yml up -d --build

El puerto 4749 solo sirve `/u/`, `/c/` y sus imágenes. Iniciar sesión, la biblioteca y los ajustes no existen ahí. Ponle delante tu proxy, un túnel o Tailscale Funnel (`tailscale funnel --bg --https=8443 4749`), y escribe esa dirección en Ajustes, Cuenta y servidor, Dirección pública.

Sin publicar nada, también puedes mandar el archivo.

## Después, si la comunidad lo pide

1. **Seguir una lista:** tu Voyen consulta el enlace y te dice qué se agregó.
2. **Comentarios sin spoilers,** visibles al llegar a ese episodio.
3. **ActivityPub.** Lo usan NeoDB y BookWyrm. Obliga a moderar y a mantener compatibilidad con otras apps.

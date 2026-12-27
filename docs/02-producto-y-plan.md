# Producto y plan de trabajo

## Promesa

**Voyen sabe en qué vas.** Películas, series, anime, manga, libros, novelas, videos, podcasts y juegos en un solo lugar tuyo, con lo que viste, cuándo, dónde y con quién.

## Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Alcance inicial | Personal, un usuario | Es el uso real de hoy. El esquema ya separa datos por usuario |
| Despliegue | Un contenedor y un archivo de datos | Ryot exige PostgreSQL y Yamtrack exige Redis |
| Base de datos | SQLite, incluida en Node | Respaldar es copiar un archivo. Sustituye la idea inicial de PostgreSQL + Prisma |
| Servidor | Hono sobre Node, TypeScript sin compilar | Una API REST única para la web, la extensión y terceros. Sustituye a Next.js |
| Web | React + Vite, instalable | Una app detrás de sesión no gana nada con render en servidor |
| Estilos | CSS propio con variables | La marca no debe parecerse a una librería |
| Idiomas | Español e inglés desde el inicio | Añadirlos después cuesta más; es petición abierta en Ryot |
| Licencia | Pendiente, la decide el autor al publicar | Recomendada: AGPL-3.0, obliga a compartir mejoras incluso si se ofrece como servicio |

## Reglas del modelo

1. **El historial es la verdad.** Cada vez que ves o lees algo se crea un evento. El avance se calcula a partir de ellos.
2. **La fecha puede ser desconocida.** "Ya la había visto" cuenta en totales, pero no ensucia las gráficas por día.
3. **Repetir no borra.** Volver a ver una serie abre una vuelta nueva y conserva la anterior.
4. **Un canal es una obra; sus videos son eventos.** Así 5,000 videos de YouTube no entierran la biblioteca.
5. **Ante la duda, preguntar.** Una captura sin coincidencia exacta va a "Por confirmar". Al resolverla se guarda el alias.
6. **Al día no es pendiente.** Una serie vista hasta el último episodio emitido sale de "Sigue con" y vuelve sola cuando hay uno nuevo.

## Alcance de la versión 1

- [x] Cuenta, sesión y tokens de acceso
- [x] Búsqueda única en todas las fuentes
- [x] Tipos propios ("registrar cualquier cosa")
- [x] Inicio: en qué voy, un toque para avanzar, enlace para seguir, próximos episodios
- [x] Biblioteca con filtros
- [x] Ficha con avance, episodios, historial, calificación, notas y dónde ver
- [x] Diario por día
- [x] Números: horas, medios, plataformas, abandonos, pendientes y costo por hora de suscripciones
- [x] Por confirmar, con alias aprendidos
- [x] Extensión de navegador para video y lectura
- [x] Importar Netflix, YouTube, Letterboxd, Goodreads y MyAnimeList, con vista previa
- [x] Webhooks de Jellyfin y Plex
- [x] Exportar, restaurar y respaldar
- [x] App instalable con "compartir a Voyen"
- [x] Docker

## Fuera de la versión 1, a propósito

Red social, recomendaciones con IA, música, app nativa (sus bases están en `06-movil-y-nube.md`), varios usuarios en la interfaz, descarga o reproducción de contenido.

## Fases

| Fase | Entrega | Se acepta cuando |
|---|---|---|
| 1. Núcleo | Base de datos, sesión, eventos, avance | Las pruebas cubren episodios, capítulos, páginas, vueltas y borrados |
| 2. Fuentes | Siete fuentes y portadas locales | Cada una responde en vivo |
| 3. Captura | Coincidencias, bandeja, webhooks, extensión | La misma captura dos veces cuenta una vez |
| 4. Importar | Cinco formatos | Importar dos veces no duplica |
| 5. Interfaz | Marca y todas las pantallas | Revisada en claro, oscuro, celular y escritorio |
| 6. Validación | Extremo a extremo, seguridad, accesibilidad, Docker | Todo en verde y documentado en `05-validacion.md` |

## Criterio de corte

Tras un mes de uso real: si dejaste de registrar, no se agregan funciones. Se quita fricción o se cierra el proyecto.

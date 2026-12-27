# Validación

Fecha: 27 de diciembre de 2026.

## Verificado

| Prueba | Resultado |
|---|---|
| Reglas y API (`npm test`) | 82 de 82, incluidas las del asistente |
| Fuentes reales (`npm run test:live`) | 10 de 10. Las de Wikipedia fallaron a la primera por su límite de peticiones y pasaron al esperar. Sin TMDB, que requiere clave |
| Navegador (`npm run test:e2e`) | 23 de 23: landing, legales, alta, registro, banner, historial largo, sagas, calendario, asistente, importación, bandeja, inglés, sin conexión, extensión, editar y borrar registros, volver a empezar, restaurar un respaldo, suscripciones, tipos propios, revocar accesos y cambiar contraseña |
| Accesibilidad con axe, WCAG A y AA | Sin faltas en las páginas, vistas de biblioteca y pestañas de Ajustes, en 5 combinaciones de tamaño y tema |
| Desbordes horizontales | Ninguno a 375, 768, 1440 y 2340 px |
| Dependencias (`npm audit`) | 0 vulnerabilidades conocidas |
| Docker | Construye, corre sin root, en solo lectura y sin privilegios, responde en `/api/health` y procesa imágenes. |
| MCP | El inspector oficial se conecta, lista 11 herramientas y busca |
| Enlaces directos | 12 de 13 responden. Crunchyroll rechaza a los robots, así que se comprueba a mano |

axe no evalúa el contraste del texto sobre imágenes. Eso se revisó a ojo en capturas.

## Velocidad

Con 3,000 obras y 63,750 registros, en el equipo de desarrollo:

| Vista | Antes | Ahora |
|---|---|---|
| Inicio | 2,674 ms | 171 ms |
| Biblioteca | 409 ms | 11 ms |
| Por plataforma | 522 ms | 151 ms |
| Por saga | no terminaba | 18 ms |
| Diario | 173 ms | 1 ms |
| Números, un año | | 83 ms |
| Números, todo el tiempo | | 286 ms |

La página principal pesa 124 KB de JavaScript comprimido. Una portada de 1.5 MB queda en 124 KB.

## Fallos encontrados al ampliar las pruebas

- Unir dos fichas perdía las etiquetas y la saga de una de ellas.
- Si Wikidata o Wikipedia pedían esperar, no se podía agregar una película. Ahora se guarda y se completa después.
- "Ignorar siempre" no se podía revertir desde la interfaz.

## Seguridad

Se revisaron acceso, permisos, entradas y descargas externas. Se corrigió:

- El límite de intentos de contraseña se podía evadir con peticiones simultáneas.
- El respaldo del día se borraba antes de tener listo el nuevo.
- Los archivos de datos se creaban legibles para otros usuarios del equipo.

Fue una revisión propia, no una auditoría externa.

## Sin verificar

- Safari y Firefox. Las pruebas de navegador usan Chromium.
- TMDB con una clave real.
- Plex y Jellyfin reales. Se probó con mensajes de ejemplo.
- La extensión en sitios reales. Se probó en una página local con el permiso ya concedido.
- Una conversación completa con un asistente de IA real.
- El envío de avisos a un servicio real.
- Instalación en un teléfono físico.
- Disponibilidad legal del nombre Voyen.
- Los textos legales describen lo que hace la app, pero no los revisó un abogado.

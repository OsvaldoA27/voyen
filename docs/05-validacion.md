# Validación

Fecha: 26 de diciembre de 2026.

## Verificado

| Prueba | Resultado |
|---|---|
| Reglas y API (`npm test`) | 55 de 55 |
| Fuentes reales (`npm run test:live`) | 10 de 10. Sin TMDB, que requiere clave |
| Navegador (`npm run test:e2e`) | 11 de 11: landing, legales, alta, registro, importación, bandeja, inglés, sin conexión y extensión |
| Accesibilidad con axe, WCAG A y AA | Sin faltas en 10 páginas y 5 combinaciones de tamaño y tema |
| Desbordes horizontales | Ninguno a 375, 768, 1440 y 2340 px |
| Dependencias (`npm audit`) | 0 vulnerabilidades conocidas |
| Docker | Construye, corre sin root, en solo lectura y sin privilegios |

axe no evalúa el contraste del texto sobre imágenes. Eso se revisó a ojo en capturas.

## Velocidad

Con 3,000 obras y 39,000 registros, en el equipo de desarrollo:

| Vista | Tiempo |
|---|---|
| Inicio | 69 ms |
| Biblioteca | 11 ms |
| Diario | 11 ms |
| Números, todo el tiempo | 110 ms (antes 735) |
| Filtros | 27 ms (antes 234) |
| Exportar todo, 20 MB | 502 ms |

Carga en local: contenido principal entre 0.4 y 1.6 s, sin saltos de diseño.

## Seguridad

Se revisaron acceso, permisos, entradas y descargas externas. Se corrigió:

- El límite de intentos de contraseña se podía evadir con peticiones simultáneas.
- El respaldo del día se borraba antes de tener listo el nuevo.
- Los archivos de datos se creaban legibles para otros usuarios del equipo.

Fue una revisión propia, no una auditoría externa.

## Sin verificar

- TMDB con una clave real.
- Plex y Jellyfin reales. Se probó con mensajes de ejemplo.
- La extensión en sitios reales. Se probó en una página local con el permiso ya concedido.
- Instalación en un teléfono físico.
- Disponibilidad legal del nombre Voyen.
- Los textos legales describen lo que hace la app, pero no los revisó un abogado.

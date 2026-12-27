# Arquitectura

Un proceso de Node sirve la API y la web compilada. Los datos viven en un archivo SQLite dentro de `DATA_DIR`, junto con las portadas y los respaldos.

```
web, extensión, Plex, Jellyfin, app futura
                  |
              API REST (Hono)
                  |
   reglas (library, capture, stats, importers)
          |                     |
       SQLite            fuentes externas
```

## Servidor (`server/`)

| Archivo | Responsabilidad |
|---|---|
| `app.ts` | Rutas, validación con zod, permisos y cabeceras de seguridad |
| `library.ts` | Obras, eventos, avance y vistas |
| `capture.ts` | Decide qué hacer con lo que llega de fuera |
| `importers.ts` | Netflix, YouTube, Letterboxd, Goodreads, MyAnimeList |
| `providers.ts` | Una entrada por fuente, todas con la misma forma: `search` y `details` |
| `net.ts` | Salidas a internet: esperas por servidor y bloqueo de direcciones privadas |
| `jobs.ts` | Tareas de fondo, imágenes y respaldo |
| `stats.ts` · `portability.ts` · `auth.ts` · `db.ts` | Números, exportar y restaurar, acceso, base y migraciones |

Las reglas no conocen HTTP y las rutas no contienen reglas. Agregar una fuente es agregar una entrada en `PROVIDERS`.

## Web (`web/`)

- `lib/`: lógica sin interfaz (API, formato, idioma, avance, tema).
- `components/`: piezas reutilizables. `components/landing/` solo sirve a la presentación.
- `pages/`: una por pantalla. Landing, legales, Números y Ajustes se cargan aparte.

## Decisiones que conviene recordar

- **El avance no se guarda, se calcula** a partir del historial. Corregir un registro corrige todo.
- **Las migraciones** son una lista en `db.ts`. Solo se agregan al final; nunca se editan las anteriores.
- **Renovar datos no es actividad.** No cambia el orden de Inicio.
- **Un acceso no puede tomar la cuenta.** Contraseña, accesos, exportar y restaurar exigen sesión.
- **Cambiar la contraseña cierra las demás sesiones, no los accesos.** Los de la extensión y el teléfono se revocan en Ajustes.
- **Las direcciones que vienen de fuera** se revisan al conectar, no antes, para que un cambio de DNS no abra la red local.

## Límites conocidos

Los atajos deliberados están marcados con `ponytail:` en el código. El principal: el contador de intentos de contraseña vive en memoria y se reinicia con el servidor.

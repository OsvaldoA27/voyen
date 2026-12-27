# Contribuir

Gracias por el interés. Reportes, ideas y código son bienvenidos, en español o en inglés.

## Antes de escribir código

Para algo más grande que un arreglo, abre primero una idea. Así no trabajas en algo que [ya se decidió](docs/09-decisiones.md) no incluir.

## Preparar el equipo

Necesitas Node 22.18 o más nuevo.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run dev
```

## Reglas del código

- Nombres en inglés, comentarios en español. Un comentario dice por qué, no qué.
- Textos de la interfaz en los dos idiomas: `t('Guardar', 'Save')`.
- Antes de agregar una dependencia, revisa si Node o el navegador ya lo hacen.
- Los permisos se comprueban en el servidor. La interfaz solo evita ofrecer lo que no se puede.
- Dónde va cada cosa: [Cómo agregar algo](docs/09-decisiones.md#cómo-agregar-algo).

## Solicitud de cambio

`master` no recibe cambios directos. Todo pasa por una rama y una solicitud.

1. Crea una rama desde `master`.
2. Haz el cambio con su prueba.
3. Corre `npx prettier --check .`, `npm run typecheck`, `npm test`, `npm run build` y `npm run test:e2e`.
4. Abre la solicitud. Se integra cuando "Verificación" y el análisis de código están en verde y no quedan comentarios abiertos.

Mensajes de commit: `VOY-12 - feat: descripción`, con `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf` o `security`. Si no tienes código, usa el número de la solicitud.

## Licencia

Al contribuir aceptas que tu aporte se publique con la licencia [AGPL-3.0](LICENSE) del proyecto.

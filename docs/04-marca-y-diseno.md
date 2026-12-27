# Marca y diseño

**Nombre.** Voyen, de "voy en". Es lo que la app responde.

**Símbolo.** Una palomita que también es V y termina en cola de separador de libro. Archivos en `docs/marca/`.

**Firma.** El listón rosa con cola cortada. Marca hasta dónde vas: horizontal en el avance, colgado en las portadas de la landing. No se usa como adorno.

## Color

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo | `#fafafa` | `#0a0a0b` |
| Barra lateral | `#f4f4f5` | `#060607` |
| Superficie | `#ffffff` | `#131315` |
| Elevado | `#e7e7ea` | `#1f1f22` |
| Acento | `#d6006f` | `#e0087a` |
| Acento como texto | `#c40066` | `#ff5cab` |

El rosa mexicano se reserva para la acción principal, el avance y la selección. El resto del color lo ponen las obras. Los negros son profundos, sin llegar a `#000`, para que las portadas resalten.

## Tipografía

Bricolage Grotesque en títulos y en la frase "Voy en"; Figtree en lo demás. Pesos de 400 a 600.

## Vista tipo streaming, con una diferencia

De esas apps se toma la imagen ancha, las filas horizontales y el uso de toda la pantalla. No se toma el catálogo infinito: cada portada muestra tu avance y su botón para registrar lo siguiente. Si la fuente no tiene imagen ancha, se usa la portada desenfocada. En la ficha la imagen siempre va desenfocada porque lleva texto encima.

## Piezas

- **Banner:** la imagen se funde con la primera fila. Cambia cada 9 segundos y se detiene al tocarlo, enfocarlo o pasar el puntero. No gira con movimiento reducido.
- **Seguir:** tarjetas horizontales con el avance. Las demás filas usan portadas verticales.
- **Listas desplegables:** un solo componente, `Select`. No se usan `select` sueltos.
- **Ajustes:** cinco pestañas. Lo que se usa una vez queda plegado.
- **Landing:** cada sección tiene una composición distinta y enseña la app real. No se dibujan pantallas falsas. Usa todo el ancho hasta 2600 px y el texto crece con la pantalla. La acción principal es instalar; GitHub queda siempre a la vista en la barra fija.

## Reglas

- Cuadrícula de 4 px. Radios: 8 a 10 en controles, 12 a 16 en paneles.
- Frases en minúscula normal, sin emojis, sin guiones largos, sin exclamaciones.
- Un solo juego de íconos: Phosphor.
- El movimiento explica algo y se apaga si el sistema lo pide.
- Contraste mínimo AA en ambos temas. Los tonos del mapa de calor están validados como escala de un solo color.

## Imágenes de la landing

Obras de dominio público o CC0 de Wikimedia Commons, listadas en `/creditos`. Las capturas se generan con `npm run shots`, que usa solo esas obras.

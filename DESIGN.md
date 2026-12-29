# Cara A / Cara B

El sistema visual de The Appden. Una carpeta de disco: fondo liso, una sola letra muy grande y el color de la portada ocupándolo todo cuando algo suena.

Referencias (biblioteca de diseño): `sistema/paul-kalkbrenner` por la letra enorme sobre plano y `sistema/midlife-engineering` por la botonera sobria con un único color de señal.

## Color

| Uso | Cara A (claro) | Cara B (oscuro) |
|---|---|---|
| Fondo | `#d9dad6` | `#0e0e0e` |
| Tinta: texto y acciones | `#0e0e0e` | `#f6f6f2` |
| Señal: lo que suena | `#ff5a1f` | `#ff5a1f` |

- Los botones principales van en tinta. **El naranja solo significa «esto suena»** (y la hoja de la puerta del logo).
- Verde y rojo, solo para dinero a favor y en contra, y para errores.
- **Campo de portada:** la portada tiñe una superficie entera (inicio, reproductor, canción, álbum). `useCoverField` elige el tono y la tinta con más contraste, y redefine los tokens dentro de `[data-field]`: ningún componente necesita saberlo.
- **Portadas sin imagen:** `sleeve.tsx` dibuja una distinta para cada canción a partir de su id.

## Letra

Archivo Variable, una sola familia. La jerarquía la da la **anchura**, además del tamaño: títulos anchos (112 %), texto al 100 %. `StretchTitle` llena el ancho disponible y, mientras suena la canción, su anchura sigue al bajo. Es el único gesto llamativo.

- Título de página 34 px (48 en escritorio); sección 20; texto 15 a 17; nunca menos de 13.

## Forma y espacio

- Radios de 8 a 12 px. Círculo solo para personas y para reproducir.
- Separar con aire y con una línea fina antes que con cajas. No hay cajas dentro de cajas.
- Zona táctil mínima de 44 px.

## Movimiento

De 150 a 250 ms, para explicar un cambio. Con «reducir movimiento» activado, no se mueve nada.

## Lo que no se hace

Degradados decorativos, cristal, brillos, sombras de color, rótulos pequeños en mayúsculas sobre los títulos, bordes laterales de color, emojis como iconos. El único degradado permitido es el que hace legible un título sobre una foto.

## Temas

Cara A y Cara B siguen al sistema por defecto. Los temas anteriores continúan disponibles en Perfil → Aspecto; las reglas de esta página se aplican a `data-style='cara'`. Detalles técnicos en `docs/THEMES.md`.

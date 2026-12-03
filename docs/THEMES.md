# Temas

Cada tema se define con cinco colores semilla, una tipografía, un radio de esquinas, un interruptor de cristal y un acabado. El motor deriva a partir de ahí todos los tokens CSS (escalas de marca y grises, superficies, texto sobre el color principal, etc.).

| Archivo | Qué hace |
|---|---|
| `src/lib/theme/themes.ts` | Presets, parejas de fuentes y tipos |
| `src/lib/theme/engine.ts` | Deriva los tokens, los aplica a `<html>`, guarda la elección (`localStorage: appden:theme`) y expone `useTheme()` |
| `src/lib/theme/color.ts` | Mezclas de color y contraste WCAG |
| `src/styles/themes.css` | Acabados por tema (`html[data-style=…]`): Aqua, neón, brutalista… |
| `src/styles/theme-scales.css` | Rojo, verde, ámbar…, invertidos en temas claros. Se genera con `node scripts/gen-theme-scales.cjs` |
| `src/components/theme/ThemeStudio.tsx` | Selector y editor en Perfil → Tema |

## Cómo funciona

- **Claro u oscuro** se decide por el brillo del fondo, así que no hay que configurarlo aparte.
- En Tailwind, `white` es el color del texto del tema y `black` su opuesto. Por eso `text-white` y `bg-white/5` siguen funcionando en temas claros sin tocar los componentes. Si necesitas un blanco de verdad (por ejemplo, un brillo de cristal), usa `rgb(255 255 255 / x)` en CSS.
- En temas claros se invierten las escalas: `brand-300` y `red-300` pasan a ser tonos oscuros y legibles, y `brand-900` un relleno suave.
- Si un color elegido no llega al contraste mínimo, el motor lo ajusta solo (texto 7:1, acentos 3:1 o 4.5:1).
- Las fuentes de Google se cargan solo cuando el tema activo las necesita. Urbanist va incluida en la app y la del sistema no se descarga.
- Atributos que pone el motor en `<html>`: `data-mode`, `data-style`, `data-glass` y `data-mono`.

## Añadir un preset

1. Añade una entrada a `THEME_PRESETS` en `themes.ts` (con `family: 'appden' | 'socio' | 'clasico'`).
2. Si quieres un acabado nuevo, añade el id a `ThemeStyle`, a `STYLES` en `engine.ts` y a `STYLE_OPTIONS` en `ThemeStudio.tsx`, y escribe sus reglas en `themes.css`.

Ganchos del reproductor disponibles para los acabados: `.player-play`, `.player-skip`, `.lcd`, `.lcd-full`, `.progress-track`, `.progress-value`, `.player-cover`, `.mini-player` y `.player-bar`.

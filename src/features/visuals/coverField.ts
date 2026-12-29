// ============================================================
// Flat colour field taken from a cover, with a legible ink on top. Every token the components
// use (`white`, `gray-*`, `brand-300`…) is redefined inside the field, so nothing inside it
// needs to know which colour it stands on.
// ============================================================
import { useMemo, type CSSProperties } from 'react'
import { sleeveColors } from '@components/music/sleeve'
import { BLACK, WHITE, contrast, hexToRgb, luminance, mix, triplet, type Rgb } from '@lib/theme/color'
import { parseCss, useCoverPalette } from '@features/visuals/coverPalette'

const DARK_INK: Rgb = [14, 14, 14]
const LIGHT_INK: Rgb = [246, 246, 242]

/** Mid tones leave no room for secondary text: push the colour clearly to one side. */
function settle(color: Rgb): Rgb {
    let out = color
    const light = luminance(color) > 0.16
    for (let i = 0; i < 24 && (light ? luminance(out) < 0.34 : luminance(out) > 0.075); i += 1) out = mix(out, light ? WHITE : BLACK, 0.07)
    return out
}

export function fieldStyle(color: Rgb): CSSProperties {
    const field = settle(color)
    const ink = contrast(field, DARK_INK) >= contrast(field, LIGHT_INK) ? DARK_INK : LIGHT_INK
    const at = (amount: number) => triplet(mix(field, ink, amount))
    return {
        '--field': triplet(field),
        '--ink': triplet(ink),
        '--ink-inverse': triplet(field),
        '--gray-200': at(0.94),
        '--gray-300': at(0.88),
        '--gray-400': at(0.78),
        '--gray-500': at(0.72),
        '--brand-300': triplet(ink),
        '--brand-400': triplet(ink),
        '--pink-400': triplet(ink),
    } as CSSProperties
}

export function useCoverField(src: string | null | undefined, seed: string | null | undefined): CSSProperties | undefined {
    const palette = useCoverPalette(src, seed)
    return useMemo(() => {
        if (!seed) return undefined
        if (!src) return fieldStyle(hexToRgb(sleeveColors(seed)[0]))
        return palette?.[0] ? fieldStyle(parseCss(palette[0])) : undefined
    }, [palette, src, seed])
}

// Small sRGB helpers used to derive a full token set from a handful of seed colours.

export type Rgb = [number, number, number]

export const WHITE: Rgb = [255, 255, 255]
export const BLACK: Rgb = [0, 0, 0]

export function isHexColor(value: unknown): value is string {
    return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim())
}

export function hexToRgb(hex: string): Rgb {
    let value = hex.trim().replace('#', '')
    if (value.length === 3) value = value.split('').map((c) => c + c).join('')
    const n = Number.parseInt(value, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex([r, g, b]: Rgb): string {
    return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/** Linear blend: amount 0 returns `a`, 1 returns `b`. */
export function mix(a: Rgb, b: Rgb, amount: number): Rgb {
    return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * amount)) as Rgb
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function luminance([r, g, b]: Rgb): number {
    const channel = (c: number) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: Rgb, b: Rgb): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
}

/** Pushes `color` towards `towards` until it reaches `min` contrast against `bg`. */
export function ensureContrast(color: Rgb, bg: Rgb, towards: Rgb, min: number): Rgb {
    let out = color
    for (let step = 1; step <= 20 && contrast(out, bg) < min; step++) out = mix(color, towards, step * 0.05)
    return out
}

/** "r g b" triplet for `rgb(var(--x) / <alpha>)` tokens. */
export function triplet([r, g, b]: Rgb): string {
    return `${r} ${g} ${b}`
}

// ============================================================
// Colours of what is playing, read from the cover on the device.
// Pixels are decoded once per cover and shared by every consumer.
// ============================================================
import { useEffect, useState } from 'react'
import { coverAt } from '@lib/images'
import { BLACK, WHITE, luminance, mix, type Rgb } from '@lib/theme/color'

const SAMPLE = 24
const PALETTE_SIZE = 5

const pixelCache = new Map<string, Promise<Uint8ClampedArray | null>>()
const paletteCache = new Map<string, string[]>()

/** Signed URLs change every day; the path does not. */
export const coverKey = (src: string): string => (src.startsWith('data:') ? src : src.split('?')[0])

/** 24x24 RGBA pixels of a cover, or null when it cannot be read (network, CORS). */
export function readCoverPixels(src: string): Promise<Uint8ClampedArray | null> {
    const key = coverKey(src)
    let pending = pixelCache.get(key)
    if (!pending) {
        pending = decode(src)
        pixelCache.set(key, pending)
    }
    return pending
}

function decode(src: string): Promise<Uint8ClampedArray | null> {
    return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.decoding = 'async'
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas')
                canvas.width = SAMPLE
                canvas.height = SAMPLE
                const ctx = canvas.getContext('2d', { willReadFrequently: true })
                if (!ctx) return resolve(null)
                ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE)
                resolve(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data)
            } catch {
                // Tainted canvas (no CORS headers): callers keep their default.
                resolve(null)
            }
        }
        img.onerror = () => resolve(null)
        img.src = coverAt(src, 160)
    })
}

export const toCss = ([r, g, b]: Rgb): string => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`

export function parseCss(color: string): Rgb {
    const parts = color.match(/[\d.]+/g)?.map(Number) ?? []
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
}

const saturation = ([r, g, b]: Rgb): number => {
    const max = Math.max(r, g, b)
    return max === 0 ? 0 : (max - Math.min(r, g, b)) / max
}

const distance = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

function fromHsl(hue: number, sat: number, light: number): Rgb {
    const h = ((hue % 360) + 360) % 360
    const a = sat * Math.min(light, 1 - light)
    const channel = (n: number) => {
        const k = (n + h / 30) % 12
        return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
    }
    return [channel(0), channel(8), channel(4)]
}

/**
 * Groups pixels in coarse colour cells and keeps the heaviest ones that are clearly
 * different from each other. Vivid cells weigh more than dark or grey ones.
 */
export function extractPalette(data: Uint8ClampedArray): string[] {
    const cells = new Map<number, { sum: Rgb; count: number }>()
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue
        const id = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5)
        const cell = cells.get(id) ?? { sum: [0, 0, 0], count: 0 }
        cell.sum[0] += data[i]
        cell.sum[1] += data[i + 1]
        cell.sum[2] += data[i + 2]
        cell.count += 1
        cells.set(id, cell)
    }

    const ranked = Array.from(cells.values())
        .map(({ sum, count }) => {
            const color: Rgb = [sum[0] / count, sum[1] / count, sum[2] / count]
            const bright = Math.max(...color) / 255
            return { color, score: Math.sqrt(count) * (0.2 + saturation(color) * 1.6 * (bright > 0.18 ? 1 : 0.15)) }
        })
        .sort((a, b) => b.score - a.score)
    if (ranked.length === 0) return []

    const picked: Rgb[] = []
    // Loosen the "clearly different" rule until there are enough colours.
    for (const minimum of [110, 70, 40]) {
        for (const { color } of ranked) {
            if (picked.length >= PALETTE_SIZE) break
            if (picked.every((other) => distance(other, color) >= minimum)) picked.push(color)
        }
        if (picked.length >= 4) break
    }
    // Single-colour covers: complete the set with lighter and darker versions.
    for (let step = 0; picked.length < 4; step += 1) {
        picked.push(mix(picked[0], step % 2 === 0 ? WHITE : BLACK, 0.25 + step * 0.1))
    }
    return picked.map(toCss)
}

/** Coherent palette for songs without a cover: always the same one for the same seed. */
export function proceduralPalette(seed: string): string[] {
    const cacheKey = `seed:${seed}`
    const cached = paletteCache.get(cacheKey)
    if (cached) return cached

    let hash = 0
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0
    const base = Math.abs(hash) % 360
    const spread = 26 + (Math.abs(hash >> 9) % 18)
    const palette = [
        fromHsl(base, 0.68, 0.5),
        fromHsl(base + spread, 0.62, 0.46),
        fromHsl(base - spread, 0.58, 0.42),
        fromHsl(base + spread * 2, 0.55, 0.55),
        fromHsl(base + 180, 0.4, 0.42),
    ].map(toCss)
    paletteCache.set(cacheKey, palette)
    return palette
}

/** Moves a colour's luminance inside a range, so text on top (or the colour itself) stays legible. */
export function toneColor(color: string, min: number, max: number): Rgb {
    let out = parseCss(color)
    for (let step = 0; step < 30 && luminance(out) > max; step += 1) out = mix(out, BLACK, 0.1)
    for (let step = 0; step < 30 && luminance(out) < min; step += 1) out = mix(out, WHITE, 0.1)
    return out
}

function known(src: string | null | undefined, seed: string | null | undefined): string[] | null {
    if (!seed) return null
    return src ? paletteCache.get(coverKey(src)) ?? null : proceduralPalette(seed)
}

/**
 * Palette (4-5 `rgb()` colours) of a cover. `seed` identifies the song: null means nothing is
 * playing and gives null. While a new cover loads, the previous palette stays.
 */
export function useCoverPalette(src: string | null | undefined, seed: string | null | undefined): string[] | null {
    const [palette, setPalette] = useState<string[] | null>(() => known(src, seed))

    useEffect(() => {
        const ready = known(src, seed)
        if (ready || !src || !seed) {
            setPalette(ready)
            return
        }
        let cancelled = false
        void readCoverPixels(src).then((data) => {
            const colors = data ? extractPalette(data) : []
            const result = colors.length > 0 ? colors : proceduralPalette(seed)
            paletteCache.set(coverKey(src), result)
            if (!cancelled) setPalette(result)
        })
        return () => {
            cancelled = true
        }
    }, [src, seed])

    return palette
}

// Theme engine: derives every CSS token from a theme's seeds, applies it to <html>,
// persists the choice on this device and exposes it to React.

import { storageNamespace } from '@lib/demo/flag'
import { useSyncExternalStore } from 'react'
import { BLACK, WHITE, contrast, ensureContrast, hexToRgb, isHexColor, luminance, mix, rgbToHex, triplet, type Rgb } from './color'
import { AUTO_THEME, DEFAULT_THEME_ID, FONT_PAIRS, THEME_PRESETS, findFontPair, findPreset, type ThemeConfig, type ThemeSeeds, type ThemeStyle } from './themes'

export type ThemeMode = 'dark' | 'light'

export interface ThemeState {
    /** Preset currently selected (and the base of the custom theme, if any). */
    presetId: string
    /** User edits on top of the preset. Null = the preset as designed. */
    custom: ThemeConfig | null
}

export interface ResolvedTheme extends ThemeConfig {
    presetId: string
    isCustom: boolean
    mode: ThemeMode
}

/** New key since the 2027 redesign: everyone starts on the new default once, and the old choice stays untouched under `:theme`. */
const STORAGE_KEY = `${storageNamespace}:theme-3`
/** Read by the inline boot script in index.html to paint the right background before JS loads. */
const BOOT_KEY = `${storageNamespace}:theme-boot`
const STYLES: ThemeStyle[] = ['cara', 'guarida', 'aqua', 'neon', 'tape', 'brutal', 'deco', 'sticker', 'soft', 'plain']

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const

/** How far each gray step sits from the background towards the text colour. */
const GRAY_INK: Record<number, number> = { 50: 0.97, 100: 0.93, 200: 0.86, 300: 0.76, 400: 0.64, 500: 0.5, 600: 0.38, 700: 0.28, 800: 0.18, 900: 0.11, 950: 0.06 }
const SURFACE_INK: Record<number, number> = { 300: 0.3, 400: 0.16, 500: 0.12, 600: 0.09, 700: 0.065, 800: 0.04 }

export function modeOf(seeds: ThemeSeeds): ThemeMode {
    return luminance(hexToRgb(seeds.bg)) > 0.36 ? 'light' : 'dark'
}

/** Accent scale as it reads on a dark background: 50 = palest tint, 950 = deepest shade. */
function accentScale(accent: Rgb): Record<number, Rgb> {
    const tint = (amount: number) => mix(accent, WHITE, amount)
    const shade = (amount: number) => mix(accent, BLACK, amount)
    return {
        50: tint(0.92), 100: tint(0.84), 200: tint(0.68), 300: tint(0.46), 400: tint(0.22),
        500: accent,
        600: shade(0.14), 700: shade(0.32), 800: shade(0.5), 900: shade(0.66), 950: shade(0.8),
    }
}

/** Full set of CSS custom properties (r g b triplets) for a theme. */
export function buildThemeTokens(config: ThemeConfig): { vars: Record<string, string>; mode: ThemeMode; chrome: string } {
    const { seeds } = config
    const mode = modeOf(seeds)
    const dark = mode === 'dark'
    const bg = hexToRgb(seeds.bg)
    const far = dark ? WHITE : BLACK
    const ink = ensureContrast(hexToRgb(seeds.ink), bg, far, 7)
    const surface = hexToRgb(seeds.surface)
    const accent = hexToRgb(seeds.accent)
    const vars: Record<string, string> = {}

    // Light themes mirror the scale, so "brand-300 text" stays readable and "brand-900 fill" stays soft.
    const scale = accentScale(accent)
    for (const step of STEPS) {
        let color = dark ? scale[step] : scale[1000 - step]
        if (step === 300) color = ensureContrast(color, bg, far, 4.5)
        if (step === 400) color = ensureContrast(color, bg, far, 3)
        vars[`--brand-${step}`] = triplet(color)
        vars[`--gray-${step}`] = triplet(mix(bg, ink, GRAY_INK[step]))
    }
    vars['--gray-400'] = triplet(ensureContrast(mix(bg, ink, GRAY_INK[400]), bg, ink, 4.5))

    for (const [step, amount] of Object.entries(SURFACE_INK)) vars[`--surface-${step}`] = triplet(mix(bg, ink, amount))
    vars['--surface-bg'] = triplet(bg)
    vars['--surface-deep'] = triplet(dark ? mix(bg, BLACK, 0.45) : mix(bg, ink, 0.05))
    vars['--surface-low'] = triplet(surface)
    vars['--surface-high'] = triplet(mix(surface, ink, dark ? 0.05 : 0.04))
    vars['--surface-higher'] = triplet(mix(surface, ink, dark ? 0.09 : 0.08))

    vars['--accent-soft'] = triplet(ensureContrast(hexToRgb(seeds.accent2), bg, far, 3))
    const onLight = mix(accent, BLACK, 0.86)
    const onDark = mix(accent, WHITE, 0.94)
    vars['--on-brand'] = triplet(contrast(accent, onLight) >= contrast(accent, onDark) ? onLight : onDark)

    // Tailwind "white" / "black" follow the theme: white = text ink, black = its opposite.
    vars['--ink'] = triplet(ink)
    vars['--ink-inverse'] = triplet(dark ? mix(bg, BLACK, 0.55) : mix(surface, WHITE, 0.5))
    vars['--scrim'] = triplet(dark ? mix(bg, BLACK, 0.6) : mix(ink, BLACK, 0.35))
    vars['--shadow-alpha'] = dark ? '1' : '0.45'

    const fonts = findFontPair(config.font)
    vars['--font-display'] = fonts.display
    vars['--font-body'] = fonts.body
    vars['--radius-scale'] = String(clampRadius(config.radius))

    return { vars, mode, chrome: rgbToHex(bg) }
}

function clampRadius(value: number): number {
    return Number.isFinite(value) ? Math.min(1.6, Math.max(0, value)) : 1
}

function sanitizeConfig(value: unknown): ThemeConfig | null {
    if (!value || typeof value !== 'object') return null
    const raw = value as Partial<ThemeConfig>
    const seeds = raw.seeds as Partial<ThemeSeeds> | undefined
    if (!seeds || !(['bg', 'surface', 'accent', 'accent2', 'ink'] as const).every((key) => isHexColor(seeds[key]))) return null
    return {
        seeds: seeds as ThemeSeeds,
        font: FONT_PAIRS.some((pair) => pair.id === raw.font) ? (raw.font as ThemeConfig['font']) : 'cara',
        radius: clampRadius(Number(raw.radius)),
        glass: raw.glass !== false,
        style: STYLES.includes(raw.style as ThemeStyle) ? (raw.style as ThemeStyle) : 'plain',
    }
}

const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

function presetConfig(id: string): ThemeConfig {
    const preset = findPreset(id === AUTO_THEME.id ? (prefersDark() ? AUTO_THEME.dark : AUTO_THEME.light) : id) ?? findPreset(DEFAULT_THEME_ID)!
    return { seeds: { ...preset.seeds }, font: preset.font, radius: preset.radius, glass: preset.glass, style: preset.style }
}

export function resolveTheme(state: ThemeState): ResolvedTheme {
    const config = state.custom ?? presetConfig(state.presetId)
    return { ...config, presetId: state.presetId, isCustom: state.custom !== null, mode: modeOf(config.seeds) }
}

// ---------------- DOM ----------------

function loadFonts(config: ThemeConfig) {
    const href = findFontPair(config.font).href
    const id = 'appden-theme-fonts'
    const existing = document.getElementById(id) as HTMLLinkElement | null
    if (!href) {
        existing?.remove()
        return
    }
    if (existing?.href === href) return
    const link = existing ?? document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = href
    if (!existing) document.head.appendChild(link)
}

function applyToDocument(theme: ResolvedTheme) {
    const root = document.documentElement
    const { vars, mode, chrome } = buildThemeTokens(theme)
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
    root.dataset.mode = mode
    root.dataset.style = theme.style
    root.dataset.glass = theme.glass ? 'on' : 'off'
    const [r, g, b] = hexToRgb(theme.seeds.accent)
    root.dataset.mono = Math.max(r, g, b) - Math.min(r, g, b) < 24 ? 'on' : 'off'
    root.style.colorScheme = mode
    root.style.backgroundColor = chrome
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', chrome)
    // Read by iOS at launch: light themes need dark status bar text.
    document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute('content', mode === 'light' ? 'default' : 'black-translucent')
    loadFonts(theme)
    try {
        window.localStorage.setItem(BOOT_KEY, JSON.stringify({ bg: chrome, mode }))
    } catch {
        // Ignore: only affects the first paint.
    }
}

// ---------------- Store ----------------

const listeners = new Set<() => void>()
let state: ThemeState = { presetId: DEFAULT_THEME_ID, custom: null }
let resolved: ResolvedTheme = resolveTheme(state)

function readStored(): ThemeState {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<ThemeState>
            const presetId = findPreset(parsed.presetId) ? (parsed.presetId as string) : DEFAULT_THEME_ID
            return { presetId, custom: sanitizeConfig(parsed.custom) }
        }
    } catch {
        // Blocked storage or bad JSON: use the default.
    }
    return { presetId: DEFAULT_THEME_ID, custom: null }
}

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => unknown }

function commit(next: ThemeState, crossFade = false) {
    state = next
    resolved = resolveTheme(next)
    const doc = document as ViewTransitionDocument
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (crossFade && doc.startViewTransition && !reduceMotion) {
        const theme = resolved
        doc.startViewTransition(() => applyToDocument(theme))
    } else {
        applyToDocument(resolved)
    }
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
        // The theme still applies for this session.
    }
    listeners.forEach((listener) => listener())
}

/** Reads the saved theme and applies it. Call once before React renders. */
export function initTheme(): void {
    state = readStored()
    resolved = resolveTheme(state)
    applyToDocument(resolved)
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
        if (state.presetId === AUTO_THEME.id && !state.custom) commit(state, true)
    })
}

/** Switches to a preset and drops any custom edits. */
export function selectPreset(id: string): void {
    if (!findPreset(id)) return
    commit({ presetId: id, custom: null }, true)
}

/** Edits the active theme; the first edit turns the preset into a custom theme. */
export function updateCustomTheme(patch: Partial<Omit<ThemeConfig, 'seeds'>> & { seeds?: Partial<ThemeSeeds> }): void {
    const base = state.custom ?? presetConfig(state.presetId)
    commit({
        presetId: state.presetId,
        custom: { ...base, ...patch, seeds: { ...base.seeds, ...patch.seeds } },
    })
}

/** Discards custom edits and goes back to the preset as designed. */
export function resetCustomTheme(): void {
    commit({ presetId: state.presetId, custom: null }, true)
}

export function getTheme(): ResolvedTheme {
    return resolved
}

export function useTheme(): ResolvedTheme {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        () => resolved,
        () => resolved
    )
}

export { THEME_PRESETS }

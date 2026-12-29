// Theme presets and font pairings. Every theme is just a few seeds: the engine
// (./engine.ts) derives the full token set, so custom themes work the same way.

export type FontPairId = 'cara' | 'urbanist' | 'system' | 'syne' | 'shrikhand' | 'archivo' | 'deco' | 'rubik' | 'outfit'

/** Visual treatment layered on top of the colours (see src/styles/themes.css). */
export type ThemeStyle = 'cara' | 'guarida' | 'aqua' | 'neon' | 'tape' | 'brutal' | 'deco' | 'sticker' | 'soft' | 'plain'

export interface ThemeSeeds {
    /** App background. Its brightness decides light or dark mode. */
    bg: string
    /** Cards and sheets. */
    surface: string
    /** Main colour: buttons, active states, progress. */
    accent: string
    /** Second colour: highlights and secondary text accents. */
    accent2: string
    /** Text colour. */
    ink: string
}

export interface ThemeConfig {
    seeds: ThemeSeeds
    font: FontPairId
    /** Corner radius multiplier: 0.2 = almost square, 1 = default, 1.4 = very round. */
    radius: number
    /** Frosted translucent bars and sheets. */
    glass: boolean
    style: ThemeStyle
}

export interface ThemePreset extends ThemeConfig {
    id: string
    label: string
    blurb: string
    /** Who proposed it, shown as a small group heading in the picker. */
    family: 'appden' | 'socio' | 'clasico'
}

export interface FontPair {
    id: FontPairId
    label: string
    display: string
    body: string
    /** Google Fonts stylesheet; null when the font ships with the app or the OS. */
    href: string | null
}

const GOOGLE = 'https://fonts.googleapis.com/css2?display=swap&'
const SYSTEM_STACK = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif"

export const FONT_PAIRS: FontPair[] = [
    { id: 'cara', label: 'Archivo variable', display: "'Archivo Variable', system-ui, sans-serif", body: "'Archivo Variable', system-ui, sans-serif", href: null },
    { id: 'urbanist', label: 'Urbanist', display: "'Urbanist', system-ui, sans-serif", body: "'Urbanist', system-ui, sans-serif", href: null },
    { id: 'system', label: 'Sistema (San Francisco)', display: SYSTEM_STACK, body: SYSTEM_STACK, href: null },
    {
        id: 'syne',
        label: 'Syne + Space Grotesk',
        display: "'Syne', 'Space Grotesk', sans-serif",
        body: "'Space Grotesk', system-ui, sans-serif",
        href: `${GOOGLE}family=Syne:wght@600..800&family=Space+Grotesk:wght@400..700`,
    },
    {
        id: 'shrikhand',
        label: 'Shrikhand + Work Sans',
        display: "'Shrikhand', 'Work Sans', serif",
        body: "'Work Sans', system-ui, sans-serif",
        href: `${GOOGLE}family=Shrikhand&family=Work+Sans:wght@400..800`,
    },
    {
        id: 'archivo',
        label: 'Archivo Black + Plex Mono',
        display: "'Archivo Black', 'Arial Black', sans-serif",
        body: "'IBM Plex Mono', ui-monospace, monospace",
        href: `${GOOGLE}family=Archivo+Black&family=IBM+Plex+Mono:wght@400;500;600;700`,
    },
    {
        id: 'deco',
        label: 'DM Serif + Manrope',
        display: "'DM Serif Display', Georgia, serif",
        body: "'Manrope', system-ui, sans-serif",
        href: `${GOOGLE}family=DM+Serif+Display&family=Manrope:wght@400..800`,
    },
    { id: 'rubik', label: 'Rubik', display: "'Rubik', system-ui, sans-serif", body: "'Rubik', system-ui, sans-serif", href: `${GOOGLE}family=Rubik:wght@400..900` },
    { id: 'outfit', label: 'Outfit', display: "'Outfit', system-ui, sans-serif", body: "'Outfit', system-ui, sans-serif", href: `${GOOGLE}family=Outfit:wght@300..800` },
]

const CARA_A: ThemeSeeds = { bg: '#d9dad6', surface: '#e8e9e5', accent: '#ff5a1f', accent2: '#0b6b3a', ink: '#0e0e0e' }
const CARA = { font: 'cara', radius: 0.55, glass: false, style: 'cara' } as const

export const THEME_PRESETS: ThemePreset[] = [
    // ---- The Appden ----
    {
        // Follows the light or dark setting of the phone: see resolveTheme().
        id: 'cara',
        family: 'appden',
        label: 'Automático',
        blurb: 'Cara A de día y Cara B de noche, como lo tengas en el móvil.',
        seeds: CARA_A,
        ...CARA,
    },
    {
        id: 'cara-a',
        family: 'appden',
        label: 'Cara A',
        blurb: 'Clara. Gris de equipo de sonido, tinta negra y naranja solo para lo que suena.',
        seeds: CARA_A,
        ...CARA,
    },
    {
        id: 'cara-b',
        family: 'appden',
        label: 'Cara B',
        blurb: 'La otra cara: la misma app con la luz apagada.',
        seeds: { bg: '#0f100f', surface: '#1b1c1b', accent: '#ff5a1f', accent2: '#9bf5a0', ink: '#edeeea' },
        ...CARA,
    },
    {
        id: 'guarida',
        family: 'appden',
        label: 'Guarida',
        blurb: 'Azul medianoche y luz de lámpara. El tema de antes.',
        seeds: { bg: '#0b0e1a', surface: '#131a2c', accent: '#ffb547', accent2: '#a99bff', ink: '#f4f1ea' },
        font: 'urbanist',
        radius: 1,
        glass: true,
        style: 'guarida',
    },
    {
        id: 'aqua',
        family: 'appden',
        label: 'Aqua',
        blurb: 'Reproductor clásico de 2005 en modo oscuro: grafito, cristal y pantalla LCD.',
        seeds: { bg: '#121417', surface: '#1c2025', accent: '#3d9bff', accent2: '#9ad9ff', ink: '#eef2f6' },
        font: 'system',
        radius: 1,
        glass: true,
        style: 'aqua',
    },
    // ---- Propuestas del socio ----
    {
        id: 'pulso',
        family: 'socio',
        label: 'Pulso',
        blurb: 'Club y electrónica nocturna. Neón sobre negro.',
        seeds: { bg: '#0b0b10', surface: '#15151d', accent: '#ff2e93', accent2: '#2ef2ff', ink: '#f5f5fa' },
        font: 'syne',
        radius: 1,
        glass: true,
        style: 'neon',
    },
    {
        id: 'cinta',
        family: 'socio',
        label: 'Cinta',
        blurb: 'Retro de los setenta: cacao, teja, mostaza y petróleo.',
        seeds: { bg: '#f6e9d2', surface: '#fbf3e4', accent: '#e8572a', accent2: '#2f7f79', ink: '#3b2314' },
        font: 'shrikhand',
        radius: 1.15,
        glass: false,
        style: 'tape',
    },
    {
        id: 'senal',
        family: 'socio',
        label: 'Señal',
        blurb: 'Brutalista y directa. Debes, te deben, saldado.',
        seeds: { bg: '#ededed', surface: '#ffffff', accent: '#ff3b1f', accent2: '#0a0a0a', ink: '#0a0a0a' },
        font: 'archivo',
        radius: 0.2,
        glass: false,
        style: 'brutal',
    },
    {
        id: 'club',
        family: 'socio',
        label: 'Club',
        blurb: 'Jazz club art déco: verde botella, oro y burdeos.',
        seeds: { bg: '#0a2a20', surface: '#0f3b2e', accent: '#d4a64a', accent2: '#c2566a', ink: '#f3ebdd' },
        font: 'deco',
        radius: 0.7,
        glass: true,
        style: 'deco',
    },
    {
        id: 'chicle',
        family: 'socio',
        label: 'Chicle',
        blurb: 'Pop y pegatinas: eléctrico, chicle, limón y menta.',
        seeds: { bg: '#fff6d8', surface: '#ffffff', accent: '#3b5bff', accent2: '#ff4fbf', ink: '#1a1a2e' },
        font: 'rubik',
        radius: 1.35,
        glass: false,
        style: 'sticker',
    },
    {
        id: 'calma',
        family: 'socio',
        label: 'Calma',
        blurb: 'Pastel y sereno. Cuentas claras, amistades largas.',
        seeds: { bg: '#f7f4ef', surface: '#ffffff', accent: '#6fa8f0', accent2: '#f08a62', ink: '#1f2a44' },
        font: 'outfit',
        radius: 1.3,
        glass: true,
        style: 'soft',
    },
    // ---- Clásicos (los de antes del rediseño) ----
    {
        id: 'naranja',
        family: 'clasico',
        label: 'Naranja',
        blurb: 'La paleta original de The Appden.',
        seeds: { bg: '#0f0a08', surface: '#1a120f', accent: '#ff5b14', accent2: '#ffaf7a', ink: '#ffffff' },
        font: 'urbanist',
        radius: 1,
        glass: true,
        style: 'plain',
    },
    {
        id: 'ultravioleta',
        family: 'clasico',
        label: 'Ultravioleta',
        blurb: 'Violeta eléctrico con toques cian.',
        seeds: { bg: '#09080f', surface: '#14121f', accent: '#9a5bff', accent2: '#6ae1f0', ink: '#ffffff' },
        font: 'urbanist',
        radius: 1,
        glass: true,
        style: 'plain',
    },
    {
        id: 'mono',
        family: 'clasico',
        label: 'Blanco y negro',
        blurb: 'Sin color, solo contraste.',
        seeds: { bg: '#0c0c0c', surface: '#161616', accent: '#d9d9d9', accent2: '#9e9e9e', ink: '#ffffff' },
        font: 'urbanist',
        radius: 1,
        glass: true,
        style: 'plain',
    },
]

/** Automatic preset: resolves to one of these two. */
export const AUTO_THEME = { id: 'cara', light: 'cara-a', dark: 'cara-b' } as const

export const DEFAULT_THEME_ID: string = AUTO_THEME.id

export function findPreset(id: string | null | undefined): ThemePreset | undefined {
    return THEME_PRESETS.find((preset) => preset.id === id)
}

export function findFontPair(id: FontPairId): FontPair {
    return FONT_PAIRS.find((pair) => pair.id === id) ?? FONT_PAIRS[0]
}

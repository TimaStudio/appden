/** Colour scale backed by CSS variables (see src/styles/theme-scales.css and src/lib/theme/engine.ts). */
const tokenScale = (name) =>
    Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((step) => [step, `rgb(var(--${name}-${step}) / <alpha-value>)`]))

const SEMANTIC_HUES = ['red', 'emerald', 'amber', 'pink', 'orange', 'violet', 'cyan', 'teal', 'sky', 'rose', 'indigo', 'fuchsia', 'neutral', 'green', 'yellow', 'blue', 'purple', 'lime']

/** Radii scale with the theme (--radius-scale): square for "Señal", rounder for "Chicle". */
const radius = (rem) => `calc(${rem}rem * var(--radius-scale, 1))`

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                // "white" is the theme's text ink and "black" its opposite, so light themes invert cleanly.
                white: 'rgb(var(--ink) / <alpha-value>)',
                black: 'rgb(var(--ink-inverse) / <alpha-value>)',
                scrim: 'rgb(var(--scrim) / <alpha-value>)',
                ...Object.fromEntries(SEMANTIC_HUES.map((hue) => [hue, tokenScale(hue)])),
                brand: {
                    50: 'rgb(var(--brand-50) / <alpha-value>)',
                    100: 'rgb(var(--brand-100) / <alpha-value>)',
                    200: 'rgb(var(--brand-200) / <alpha-value>)',
                    300: 'rgb(var(--brand-300) / <alpha-value>)',
                    400: 'rgb(var(--brand-400) / <alpha-value>)',
                    500: 'rgb(var(--brand-500) / <alpha-value>)',
                    600: 'rgb(var(--brand-600) / <alpha-value>)',
                    700: 'rgb(var(--brand-700) / <alpha-value>)',
                    800: 'rgb(var(--brand-800) / <alpha-value>)',
                    900: 'rgb(var(--brand-900) / <alpha-value>)',
                    950: 'rgb(var(--brand-950) / <alpha-value>)',
                },
                gray: {
                    50: 'rgb(var(--gray-50) / <alpha-value>)',
                    100: 'rgb(var(--gray-100) / <alpha-value>)',
                    200: 'rgb(var(--gray-200) / <alpha-value>)',
                    300: 'rgb(var(--gray-300) / <alpha-value>)',
                    400: 'rgb(var(--gray-400) / <alpha-value>)',
                    500: 'rgb(var(--gray-500) / <alpha-value>)',
                    600: 'rgb(var(--gray-600) / <alpha-value>)',
                    700: 'rgb(var(--gray-700) / <alpha-value>)',
                    800: 'rgb(var(--gray-800) / <alpha-value>)',
                    900: 'rgb(var(--gray-900) / <alpha-value>)',
                    950: 'rgb(var(--gray-950) / <alpha-value>)',
                },
                surface: {
                    900: 'rgb(var(--surface-deep) / <alpha-value>)',
                    800: 'rgb(var(--surface-800) / <alpha-value>)',
                    700: 'rgb(var(--surface-700) / <alpha-value>)',
                    600: 'rgb(var(--surface-600) / <alpha-value>)',
                    500: 'rgb(var(--surface-500) / <alpha-value>)',
                    400: 'rgb(var(--surface-400) / <alpha-value>)',
                    300: 'rgb(var(--surface-300) / <alpha-value>)',
                },
                accent: {
                    purple: '#ac8aff',
                    pink: '#ff7ac8',
                    cyan: '#6ee8ff',
                    green: '#9bffce',
                    amber: '#ffc966',
                    red: '#ff716c',
                    soft: 'rgb(var(--accent-soft) / <alpha-value>)',
                },
                'on-brand': 'rgb(var(--on-brand) / <alpha-value>)',
                // Semantic aliases (follow the active palette).
                background: 'rgb(var(--surface-bg) / <alpha-value>)',
                'on-background': 'rgb(var(--ink) / <alpha-value>)',
                primary: 'rgb(var(--brand-400) / <alpha-value>)',
                secondary: 'rgb(var(--accent-soft) / <alpha-value>)',
                'secondary-container': 'rgb(var(--brand-900) / <alpha-value>)',
                error: '#ff716c',
                'on-surface': 'rgb(var(--ink) / <alpha-value>)',
                'on-surface-variant': 'rgb(var(--gray-400) / <alpha-value>)',
            },
            fontFamily: {
                sans: ['var(--font-body)'],
                display: ['var(--font-display)'],
                headline: ['var(--font-display)'],
                body: ['var(--font-body)'],
                label: ['var(--font-body)'],
            },
            borderRadius: {
                sm: radius(0.125),
                DEFAULT: radius(0.25),
                md: radius(0.375),
                lg: radius(0.5),
                xl: radius(0.75),
                '2xl': radius(1.25),
                '3xl': radius(1.5),
                '4xl': radius(2),
            },
            backdropBlur: {
                xs: '2px',
            },
            boxShadow: {
                'glow-brand': '0 0 28px rgb(var(--brand-500) / 0.34)',
                'glow-green': '0 0 24px rgba(155,255,206,0.22)',
                'glow-purple': '0 0 24px rgb(var(--accent-soft) / 0.26)',
                'card': '0 20px 60px rgba(0,0,0,0.34)',
                'card-hover': '0 30px 90px rgba(0,0,0,0.42)',
                'ambient': '0 0 80px rgb(var(--brand-500) / 0.1)',
            },
            // Extra steps used across the UI (e.g. bg-red-400/8). Without them Tailwind silently drops the class.
            opacity: {
                3: '0.03',
                4: '0.04',
                6: '0.06',
                8: '0.08',
                12: '0.12',
                14: '0.14',
                16: '0.16',
                18: '0.18',
                22: '0.22',
                35: '0.35',
                45: '0.45',
                55: '0.55',
                65: '0.65',
                85: '0.85',
            },
            spacing: {
                header: 'var(--header-h)',
                dock: 'var(--dock-h)',
            },
            animation: {
                'fade-in': 'fadeIn 0.2s ease-out',
                'slide-up': 'slideUp 0.3s ease-out',
                'slide-down': 'slideDown 0.3s ease-out',
                'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
                'spin-slow': 'spin 3s linear infinite',
                'float-soft': 'floatSoft 6s ease-in-out infinite',
                'aurora-a': 'auroraA 22s ease-in-out infinite',
                'aurora-b': 'auroraB 28s ease-in-out infinite',
                'pop-in': 'popIn 0.34s cubic-bezier(0.2, 0.8, 0.2, 1) both',
                'reveal-up': 'revealUp 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both',
                'glow-pulse': 'glowPulse 3.2s ease-in-out infinite',
                'eq-1': 'eqBar 0.9s ease-in-out infinite',
                'eq-2': 'eqBar 0.9s ease-in-out -0.3s infinite',
                'eq-3': 'eqBar 0.9s ease-in-out -0.6s infinite',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                slideUp: {
                    '0%': { transform: 'translateY(10px)', opacity: '0' },
                    '100%': { transform: 'translateY(0)', opacity: '1' },
                },
                slideDown: {
                    '0%': { transform: 'translateY(-10px)', opacity: '0' },
                    '100%': { transform: 'translateY(0)', opacity: '1' },
                },
                floatSoft: {
                    '0%, 100%': { transform: 'translateY(0px)' },
                    '50%': { transform: 'translateY(-4px)' },
                },
                auroraA: {
                    '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
                    '50%': { transform: 'translate3d(6%, 8%, 0) scale(1.15)' },
                },
                auroraB: {
                    '0%, 100%': { transform: 'translate3d(0,0,0) scale(1.1)' },
                    '50%': { transform: 'translate3d(-8%, -6%, 0) scale(0.95)' },
                },
                popIn: {
                    '0%': { opacity: '0', transform: 'scale(0.92)' },
                    '100%': { opacity: '1', transform: 'scale(1)' },
                },
                revealUp: {
                    '0%': { opacity: '0', transform: 'translateY(0.7em)', filter: 'blur(5px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)', filter: 'blur(0)' },
                },
                glowPulse: {
                    '0%, 100%': { opacity: '0.55' },
                    '50%': { opacity: '1' },
                },
                eqBar: {
                    '0%, 100%': { transform: 'scaleY(0.3)' },
                    '50%': { transform: 'scaleY(1)' },
                },
            },
        },
    },
    plugins: [],
}

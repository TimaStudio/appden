import React, { useEffect, useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, RotateCcw } from 'lucide-react'
import { cn } from '@lib/utils'
import { isHexColor } from '@lib/theme/color'
import { FONT_PAIRS, THEME_PRESETS, type ThemePreset, type ThemeSeeds, type ThemeStyle } from '@lib/theme/themes'
import { modeOf, resetCustomTheme, selectPreset, updateCustomTheme, useTheme } from '@lib/theme/engine'

const GROUPS: { id: ThemePreset['family']; label: string }[] = [
    { id: 'appden', label: 'The Appden' },
    { id: 'socio', label: 'Propuestas de marca' },
    { id: 'clasico', label: 'Clásicos' },
]

const SEED_FIELDS: { key: keyof ThemeSeeds; label: string }[] = [
    { key: 'bg', label: 'Fondo' },
    { key: 'surface', label: 'Tarjetas' },
    { key: 'accent', label: 'Color principal' },
    { key: 'accent2', label: 'Color secundario' },
    { key: 'ink', label: 'Texto' },
]

const STYLE_OPTIONS: { id: ThemeStyle; label: string }[] = [
    { id: 'cara', label: 'Cara A / Cara B' },
    { id: 'plain', label: 'Liso' },
    { id: 'guarida', label: 'Guarida' },
    { id: 'aqua', label: 'Aqua (cristal y LCD)' },
    { id: 'neon', label: 'Neón' },
    { id: 'tape', label: 'Cinta retro' },
    { id: 'brutal', label: 'Brutalista' },
    { id: 'deco', label: 'Art déco' },
    { id: 'sticker', label: 'Pegatina' },
    { id: 'soft', label: 'Suave' },
]

/** Loads every pairing so the "Aa" previews render in their real typeface. */
function usePreviewFonts() {
    useEffect(() => {
        for (const pair of FONT_PAIRS) {
            if (!pair.href || document.querySelector(`link[data-font-preview="${pair.id}"]`)) continue
            const link = document.createElement('link')
            link.rel = 'stylesheet'
            link.href = pair.href
            link.dataset.fontPreview = pair.id
            document.head.appendChild(link)
        }
    }, [])
}

const PresetCard: React.FC<{ preset: ThemePreset; selected: boolean; edited: boolean }> = ({ preset, selected, edited }) => {
    const { bg, surface, accent, accent2, ink } = preset.seeds
    const display = FONT_PAIRS.find((pair) => pair.id === preset.font)?.display
    const radius = `${Math.max(0.15, 0.9 * preset.radius)}rem`

    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${preset.label}. ${preset.blurb}`}
            onClick={() => selectPreset(preset.id)}
            className={cn(
                'theme-card group relative flex flex-col gap-2 rounded-2xl border p-2 text-left transition-[border-color,transform,background-color] duration-200 active:scale-[0.97]',
                selected ? 'border-brand-400/70 bg-brand-500/10' : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'
            )}
        >
            {/* Miniature of the theme in its own colours and type. */}
            <span className="relative block h-[4.5rem] overflow-hidden rounded-xl" style={{ background: bg, color: ink }} aria-hidden="true">
                <span className="absolute left-2 top-1.5 text-[1.35rem] leading-none" style={{ fontFamily: display }}>
                    Aa
                </span>
                <span
                    className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 px-1.5 py-1"
                    style={{ background: surface, borderRadius: radius }}
                >
                    <i className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: accent }} />
                    <i className="h-1.5 flex-1 rounded-full opacity-30" style={{ background: ink }} />
                    <i className="h-1.5 w-3 rounded-full" style={{ background: accent2 }} />
                </span>
            </span>
            <span className="flex items-center justify-between gap-1 px-0.5 text-[12.5px] font-bold text-white">
                <span className="truncate">{preset.label}</span>
                {selected ? (
                    edited ? (
                        <span className="text-[10.5px] font-semibold text-brand-300">editado</span>
                    ) : (
                        <Check className="h-3.5 w-3.5 shrink-0 text-brand-300" />
                    )
                ) : null}
            </span>
        </button>
    )
}

const ColorField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => {
    const id = useId()
    const [draft, setDraft] = useState(value)
    useEffect(() => setDraft(value), [value])

    return (
        <div className="flex items-center gap-3 px-4 py-2.5">
            <label htmlFor={id} className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 ring-white/20" style={{ background: value }}>
                <input
                    id={id}
                    type="color"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
            </label>
            <label htmlFor={id} className="flex-1 text-sm font-semibold text-white">
                {label}
            </label>
            <input
                aria-label={`${label} en hexadecimal`}
                value={draft}
                spellCheck={false}
                maxLength={7}
                onChange={(event) => {
                    const next = event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`
                    setDraft(next)
                    if (isHexColor(next) && next.length === 7) onChange(next.toLowerCase())
                }}
                onBlur={() => setDraft(value)}
                className="tabular w-[5.5rem] rounded-lg bg-white/[0.06] px-2 py-1.5 text-center font-mono text-[13px] uppercase text-gray-200 outline-none focus:ring-2 focus:ring-brand-400/50"
            />
        </div>
    )
}

/** Theme presets plus a full editor. Everything applies instantly and is saved on this device. */
export const ThemeStudio: React.FC<{ className?: string }> = ({ className }) => {
    const theme = useTheme()
    const reduceMotion = useReducedMotion()
    const [editing, setEditing] = useState(false)
    usePreviewFonts()

    const setSeed = (key: keyof ThemeSeeds, value: string) => updateCustomTheme({ seeds: { [key]: value } })
    const mode = modeOf(theme.seeds)

    return (
        <div className={cn('space-y-4', className)}>
            {GROUPS.map((group) => (
                <div key={group.id}>
                    <p className="mb-2 px-1 text-[12.5px] font-semibold text-gray-400">{group.label}</p>
                    <div role="radiogroup" aria-label={group.label} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {THEME_PRESETS.filter((preset) => preset.family === group.id).map((preset) => (
                            <PresetCard key={preset.id} preset={preset} selected={preset.id === theme.presetId} edited={theme.isCustom} />
                        ))}
                    </div>
                </div>
            ))}

            <div className="list-group">
                <button
                    type="button"
                    aria-expanded={editing}
                    onClick={() => setEditing((open) => !open)}
                    className="list-row justify-between"
                >
                    <span>
                        <span className="block text-sm font-bold text-white">Personalizar tema</span>
                        <span className="block text-xs text-gray-400">
                            {theme.isCustom ? 'Tienes cambios propios sobre este tema.' : 'Cambia colores, letra y forma a tu gusto.'}
                        </span>
                    </span>
                    <ChevronDown className={cn('h-4 w-4 text-gray-400 transition-transform duration-300', editing && 'rotate-180')} />
                </button>

                <AnimatePresence initial={false}>
                    {editing ? (
                        <motion.div
                            key="editor"
                            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                            animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                            transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                            className="overflow-hidden"
                        >
                            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                                {SEED_FIELDS.map((field) => (
                                    <ColorField key={field.key} label={field.label} value={theme.seeds[field.key]} onChange={(value) => setSeed(field.key, value)} />
                                ))}
                                <p className="px-4 py-2 text-xs text-gray-400">
                                    Modo {mode === 'dark' ? 'oscuro' : 'claro'}: se decide por el color de fondo. Si un color no se lee bien, la app lo ajusta sola.
                                </p>

                                <label className="flex items-center gap-3 px-4 py-3">
                                    <span className="flex-1 text-sm font-semibold text-white">Tipografía</span>
                                    <select
                                        value={theme.font}
                                        onChange={(event) => updateCustomTheme({ font: event.target.value as typeof theme.font })}
                                        className="input w-[58%] max-w-[16rem] py-2 text-sm"
                                    >
                                        {FONT_PAIRS.map((pair) => (
                                            <option key={pair.id} value={pair.id}>
                                                {pair.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="flex items-center gap-3 px-4 py-3">
                                    <span className="flex-1 text-sm font-semibold text-white">Acabado</span>
                                    <select
                                        value={theme.style}
                                        onChange={(event) => updateCustomTheme({ style: event.target.value as ThemeStyle })}
                                        className="input w-[58%] max-w-[16rem] py-2 text-sm"
                                    >
                                        {STYLE_OPTIONS.map((option) => (
                                            <option key={option.id} value={option.id}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="flex items-center gap-3 px-4 py-3">
                                    <span className="w-24 text-sm font-semibold text-white">Esquinas</span>
                                    <input
                                        type="range"
                                        min={0}
                                        max={1.6}
                                        step={0.05}
                                        value={theme.radius}
                                        onChange={(event) => updateCustomTheme({ radius: Number(event.target.value) })}
                                        className="range-fill flex-1"
                                        style={{ '--fill': `${(theme.radius / 1.6) * 100}%`, '--fill-color': 'rgb(var(--brand-400))' } as React.CSSProperties}
                                        aria-valuetext={theme.radius < 0.4 ? 'Rectas' : theme.radius > 1.2 ? 'Muy redondas' : 'Redondeadas'}
                                    />
                                </label>

                                <label className="flex items-center gap-3 px-4 py-3">
                                    <span className="flex-1">
                                        <span className="block text-sm font-semibold text-white">Cristal</span>
                                        <span className="block text-xs text-gray-400">Barras y paneles translúcidos con desenfoque.</span>
                                    </span>
                                    <input
                                        type="checkbox"
                                        role="switch"
                                        checked={theme.glass}
                                        onChange={(event) => updateCustomTheme({ glass: event.target.checked })}
                                        className="theme-switch"
                                    />
                                </label>

                                {theme.isCustom ? (
                                    <div className="px-4 py-3">
                                        <button type="button" onClick={resetCustomTheme} className="btn-secondary w-full">
                                            <RotateCcw className="h-4 w-4" />
                                            Volver al tema original
                                        </button>
                                    </div>
                                ) : null}
                            </div>
                        </motion.div>
                    ) : null}
                </AnimatePresence>
            </div>
        </div>
    )
}

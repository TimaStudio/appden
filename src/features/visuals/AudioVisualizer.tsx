import React, { useEffect, useRef } from 'react'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { acquireSpectrum, readSpectrum } from '@features/visuals/audioAnalysis'
import { toCss, toneColor } from '@features/visuals/coverPalette'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { useTheme } from '@lib/theme/engine'
import { cn } from '@lib/utils'

const MAX_BANDS = 96
const WAVE_BANDS = 28

interface AudioVisualizerProps {
    variant?: 'bars' | 'wave'
    /** `rgb()` colours from left to right. Defaults to the theme's accent. */
    colors?: string[] | null
    className?: string
    /** False while something else covers it. */
    active?: boolean
    /** Loudness of the low end (0..1) on every frame, to move other things in time. */
    onBeat?: (level: number) => void
}

type Scene = { width: number; height: number; fill: CanvasGradient | string }

function themeColors(): string[] {
    const styles = getComputedStyle(document.documentElement)
    return ['--brand-300', '--brand-500'].map((name) => `rgb(${styles.getPropertyValue(name).trim().split(/\s+/).join(', ')})`)
}

function drawBars(ctx: CanvasRenderingContext2D, { width, height }: Scene, levels: Float32Array, count: number): void {
    const step = width / count
    const thickness = Math.max(2, step * 0.56)
    const reach = height / 2 - thickness / 2
    ctx.lineCap = 'round'
    ctx.lineWidth = thickness
    ctx.beginPath()
    for (let i = 0; i < count; i += 1) {
        const x = step * (i + 0.5)
        const half = Math.max(0.01, levels[i] * reach)
        ctx.moveTo(x, height / 2 - half)
        ctx.lineTo(x, height / 2 + half)
    }
    ctx.stroke()
}

function drawWave(ctx: CanvasRenderingContext2D, { width, height }: Scene, levels: Float32Array, count: number): void {
    // Three layers of the same curve: the back ones are taller and fainter.
    for (const [scale, alpha, shift] of [[1, 0.2, 2], [0.78, 0.34, 1], [0.56, 0.9, 0]] as const) {
        const y = (i: number) => height - 2 - levels[Math.min(count - 1, Math.max(0, i + shift))] * (height - 4) * scale
        const step = width / (count - 1)
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.moveTo(0, height)
        ctx.lineTo(0, y(0))
        for (let i = 0; i < count - 1; i += 1) {
            const middle = step * (i + 0.5)
            ctx.quadraticCurveTo(step * i, y(i), middle, (y(i) + y(i + 1)) / 2)
        }
        ctx.lineTo(width, y(count - 1))
        ctx.lineTo(width, height)
        ctx.closePath()
        ctx.fill()
    }
    ctx.globalAlpha = 1
}

/**
 * Canvas visualiser of the current song. Draws only while music plays and it is on screen;
 * on pause it settles and stops completely. Decorative: hidden from assistive technology.
 */
export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ variant = 'bars', colors, className, active = true, onBeat }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const levels = useRef(new Float32Array(MAX_BANDS))
    const beatRef = useRef(onBeat)
    beatRef.current = onBeat
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
    const theme = useTheme()

    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return

        const smooth = levels.current
        const fresh = new Float32Array(MAX_BANDS)
        const scene: Scene = { width: 0, height: 0, fill: '' }
        const running = isPlaying && active && !reducedMotion
        let count = WAVE_BANDS
        let onScreen = false
        let frameId = 0
        let lastFrame = 0
        let release: (() => void) | null = null

        const draw = () => {
            ctx.clearRect(0, 0, scene.width, scene.height)
            if (scene.width === 0) return
            ctx.fillStyle = scene.fill
            ctx.strokeStyle = scene.fill
            if (variant === 'bars') drawBars(ctx, scene, smooth, count)
            else drawWave(ctx, scene, smooth, count)
        }

        const frame = (now: number) => {
            const elapsed = Math.min(64, now - lastFrame || 16)
            lastFrame = now
            const bands = fresh.subarray(0, count)
            if (running) readSpectrum(bands)
            else bands.fill(0)

            // Quick to rise, slow to fall, whatever the refresh rate of the screen.
            const rise = 1 - Math.exp(-elapsed / 32)
            const fall = 1 - Math.exp(-elapsed / 170)
            let loudest = 0
            for (let i = 0; i < count; i += 1) {
                smooth[i] += (bands[i] - smooth[i]) * (bands[i] > smooth[i] ? rise : fall)
                loudest = Math.max(loudest, smooth[i])
            }
            const lows = Math.max(1, Math.round(count * 0.14))
            let beat = 0
            for (let i = 0; i < lows; i += 1) beat += smooth[i] / lows
            beatRef.current?.(beat)
            draw()
            frameId = running || loudest > 0.004 ? requestAnimationFrame(frame) : 0
        }

        const update = () => {
            if (onScreen && !reducedMotion) {
                if (running) release ??= acquireSpectrum()
                if (!frameId) {
                    lastFrame = performance.now()
                    frameId = requestAnimationFrame(frame)
                }
                return
            }
            cancelAnimationFrame(frameId)
            frameId = 0
            release?.()
            release = null
        }

        const resize = () => {
            const { clientWidth, clientHeight } = canvas
            const ratio = Math.min(2, window.devicePixelRatio || 1)
            scene.width = clientWidth
            scene.height = clientHeight
            canvas.width = Math.round(clientWidth * ratio)
            canvas.height = Math.round(clientHeight * ratio)
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
            count = variant === 'bars' ? Math.min(MAX_BANDS, Math.max(16, Math.floor(clientWidth / 9))) : WAVE_BANDS

            const palette = colors && colors.length > 0 ? colors : themeColors()
            const [min, max] = theme.mode === 'dark' ? [0.28, 0.9] : [0.04, 0.3]
            const stops = palette.map((color) => toCss(toneColor(color, min, max)))
            const gradient = ctx.createLinearGradient(0, 0, Math.max(1, clientWidth), 0)
            stops.forEach((color, index) => gradient.addColorStop(stops.length === 1 ? 0 : index / (stops.length - 1), color))
            scene.fill = gradient

            if (reducedMotion) {
                // One still picture: a calm hill instead of a jumping spectrum.
                for (let i = 0; i < count; i += 1) smooth[i] = 0.16 + 0.34 * Math.sin((Math.PI * (i + 0.5)) / count) ** 2
            }
            draw()
        }

        resize()
        const sizeObserver = new ResizeObserver(resize)
        sizeObserver.observe(canvas)
        const visibility = new IntersectionObserver((entries) => {
            onScreen = entries[entries.length - 1].isIntersecting
            update()
        })
        visibility.observe(canvas)

        return () => {
            cancelAnimationFrame(frameId)
            sizeObserver.disconnect()
            visibility.disconnect()
            release?.()
        }
    }, [variant, colors, active, isPlaying, reducedMotion, theme])

    return <canvas ref={canvasRef} aria-hidden="true" className={cn('pointer-events-none block w-full', className)} />
}

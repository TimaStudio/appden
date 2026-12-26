import React, { useEffect, useMemo, useRef } from 'react'
import { toneColor } from '@features/visuals/coverPalette'
import { useMediaQuery } from '@hooks/useMediaQuery'
import type { Rgb } from '@lib/theme/color'
import { useTheme } from '@lib/theme/engine'

const WIDTH = 64
const HEIGHT = 40
const FRAME_MS = 66

/** Centre, orbit and radius of each blob, in canvas fractions; `speed` in radians per second. */
const BLOBS = [
    { x: 0.16, y: 0.12, orbit: 0.16, radius: 0.62, speed: 0.11, phase: 0 },
    { x: 0.86, y: 0.18, orbit: 0.14, radius: 0.56, speed: -0.09, phase: 1.7 },
    { x: 0.78, y: 0.9, orbit: 0.18, radius: 0.6, speed: 0.08, phase: 3.1 },
    { x: 0.12, y: 0.88, orbit: 0.15, radius: 0.54, speed: -0.12, phase: 4.4 },
    { x: 0.5, y: 0.5, orbit: 0.24, radius: 0.42, speed: 0.07, phase: 5.6 },
]

/** Luminance limits that keep the app's text readable over the mesh, by theme mode. */
const TONES = {
    ambient: { dark: [0.02, 0.12], light: [0.62, 0.95] },
    party: { dark: [0.03, 0.17], light: [0.55, 0.95] },
} as const

interface AmbientMeshProps {
    colors: string[]
    playing: boolean
    /** Covered by something else: stop drawing. */
    suspended?: boolean
    intensity?: 'ambient' | 'party'
}

function paint(ctx: CanvasRenderingContext2D, colors: Rgb[], time: number): void {
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    BLOBS.forEach((blob, index) => {
        const angle = blob.phase + time * blob.speed
        const x = (blob.x + Math.cos(angle) * blob.orbit) * WIDTH
        const y = (blob.y + Math.sin(angle * 1.3) * blob.orbit) * HEIGHT
        const radius = blob.radius * WIDTH * (1 + Math.sin(angle * 0.7) * 0.12)
        const [r, g, b] = colors[index % colors.length].map(Math.round)
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
        gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`)
        gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.42)`)
        gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, WIDTH, HEIGHT)
    })
}

/**
 * Animated mesh gradient on a tiny canvas (about 15 frames a second, stretched by the GPU).
 * It stops by itself a few seconds after pausing, in the background and under the full player.
 */
export const AmbientMesh: React.FC<AmbientMeshProps> = ({ colors, playing, suspended = false, intensity = 'ambient' }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const { mode } = useTheme()
    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
    const target = useMemo<Rgb[]>(() => {
        const [min, max] = TONES[intensity][mode]
        return BLOBS.map((_, index) => toneColor(colors[index % colors.length], min, max))
    }, [colors, mode, intensity])

    // Survive effect restarts, so pausing or changing song never makes the mesh jump.
    const motion = useRef<{ time: number; speed: number; colors: Rgb[] | null }>({ time: 40, speed: 0, colors: null })

    useEffect(() => {
        const ctx = canvasRef.current?.getContext('2d')
        if (!ctx) return
        const state = motion.current

        if (reducedMotion || !state.colors) state.colors = target
        paint(ctx, state.colors, state.time)
        if (reducedMotion || suspended) return

        let timer = 0
        const stop = () => {
            window.clearInterval(timer)
            timer = 0
        }
        const frame = () => {
            state.speed += ((playing ? 1 : 0) - state.speed) * (playing ? 0.08 : 0.03)
            state.time += (FRAME_MS / 1000) * state.speed * 2
            let pending = 0
            state.colors = (state.colors ?? target).map((color, index) => {
                const goal = target[index]
                pending = Math.max(pending, ...color.map((value, channel) => Math.abs(goal[channel] - value)))
                return color.map((value, channel) => value + (goal[channel] - value) * 0.07) as Rgb
            })
            paint(ctx, state.colors, state.time)
            if (!playing && state.speed < 0.02 && pending < 1) stop()
        }
        const start = () => {
            if (!timer && !document.hidden) timer = window.setInterval(frame, FRAME_MS)
        }
        const onVisibility = () => (document.hidden ? stop() : start())

        start()
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            stop()
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [target, playing, suspended, reducedMotion])

    return <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} aria-hidden="true" className="ambient-mesh" data-playing={playing} data-intensity={intensity} />
}

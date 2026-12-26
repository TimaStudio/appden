import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { haptic, playTick, primeSound } from '@lib/feedback'
import { useTheme } from '@lib/theme/engine'
import { cn } from '@lib/utils'

export interface WheelSlice {
    label: string
    /** Slices with the same tone share colour (same person or same outcome). */
    tone: number
}

export interface RouletteWheelHandle {
    /** Launches the wheel as if someone had pushed it. */
    spin: () => void
}

interface RouletteWheelProps {
    slices: WheelSlice[]
    /** Called once per launch, before anything moves: returns the slice the wheel will stop at. */
    decide: () => number
    onSettled: () => void
    disabled?: boolean
    className?: string
}

const TAU = Math.PI * 2
/** Friction of a normal launch, rad/s². The real one is adjusted a little to stop at the chosen slice. */
const FRICTION = 3.2
const MIN_LAUNCH = 10
const MAX_LAUNCH = 20
/** Slower than this when letting go counts as moving the wheel, not as spinning it. */
const FLICK = 3
/** Colours from the third tone on; the first two come from the theme. */
const EXTRA_TONES = ['#f5b83d', '#3fbf8f', '#ef6f9a', '#57a8ee', '#b98cf0', '#e98a4b']

/** Uniform integer in [0, max), without modulo bias. */
export function randomInt(max: number): number {
    const limit = Math.floor(0x1_0000_0000 / max) * max
    const buffer = new Uint32Array(1)
    do crypto.getRandomValues(buffer)
    while (buffer[0] >= limit)
    return buffer[0] % max
}

const mod = (value: number, by: number) => ((value % by) + by) % by

/**
 * Prize wheel on a canvas. Drag it and let go, or call `spin()`.
 * The result is fixed before moving; the wheel then brakes with constant friction
 * (angle = v² / 2a), with the friction chosen so it runs out of speed on that slice.
 */
export const RouletteWheel = forwardRef<RouletteWheelHandle, RouletteWheelProps>(({ slices, decide, onSettled, disabled = false, className }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const pointerRef = useRef<HTMLSpanElement | null>(null)
    const faceRef = useRef<HTMLCanvasElement | null>(null)
    const angle = useRef(0)
    const frame = useRef(0)
    const spinning = useRef(false)
    const drag = useRef<{ id: number; last: number; samples: Array<{ at: number; angle: number }> } | null>(null)
    const peg = useRef({ index: 0, at: 0, tilt: 0 })
    const callbacks = useRef({ decide, onSettled })
    callbacks.current = { decide, onSettled }
    const reducedMotion = useReducedMotion()
    const theme = useTheme()

    const draw = useCallback(() => {
        const canvas = canvasRef.current
        const face = faceRef.current
        const context = canvas?.getContext('2d')
        if (!canvas || !face || !context) return
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.translate(canvas.width / 2, canvas.height / 2)
        context.rotate(angle.current)
        context.drawImage(face, -canvas.width / 2, -canvas.height / 2)
    }, [])

    // Paint the face once per size, theme or content; each frame only rotates that picture.
    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const paint = () => {
            const side = canvas.clientWidth
            if (side === 0) return
            const pixels = Math.round(side * Math.min(window.devicePixelRatio || 1, 2.5))
            if (canvas.width !== pixels) {
                canvas.width = pixels
                canvas.height = pixels
            }
            const face = faceRef.current ?? document.createElement('canvas')
            faceRef.current = face
            paintFace(face, pixels, slices, getComputedStyle(canvas).fontFamily)
            draw()
        }
        paint()
        const observer = new ResizeObserver(paint)
        observer.observe(canvas)
        return () => observer.disconnect()
    }, [slices, theme, draw])

    useEffect(() => () => window.cancelAnimationFrame(frame.current), [])

    /** Click and flapper kick whenever a peg goes past the pointer. */
    const feelPegs = useCallback(
        (now: number, speed: number) => {
            const state = peg.current
            const index = Math.floor(angle.current / (TAU / slices.length))
            if (index !== state.index) {
                state.tilt = index > state.index ? -22 : 22
                state.index = index
                // At full speed pegs are closer together than the ear can tell apart.
                if (now - state.at > 45) {
                    state.at = now
                    playTick(Math.min(1, speed / MAX_LAUNCH))
                    haptic(6)
                }
            }
            state.tilt *= 0.82
            if (pointerRef.current) pointerRef.current.style.transform = `translateX(-50%) rotate(${state.tilt.toFixed(2)}deg)`
        },
        [slices.length]
    )

    const launch = useCallback(
        (velocity: number) => {
            if (spinning.current || slices.length === 0) return
            spinning.current = true
            drag.current = null

            const target = callbacks.current.decide()
            const width = TAU / slices.length
            // Never on the line: stop somewhere in the middle 70 % of the slice.
            const inside = 0.15 + (randomInt(1000) / 1000) * 0.7
            const stop = -(target + inside) * width

            const direction = velocity < 0 ? -1 : 1
            const from = angle.current
            const firstPass = mod(direction * (stop - from), TAU)
            let speed = Math.min(MAX_LAUNCH, Math.max(MIN_LAUNCH, Math.abs(velocity)))
            let distance = firstPass
            if (reducedMotion) {
                speed = (2 * distance) / 0.7
            } else {
                const natural = (speed * speed) / (2 * FRICTION)
                distance += TAU * Math.max(2, Math.round((natural - firstPass) / TAU))
            }
            const friction = distance > 0 ? (speed * speed) / (2 * distance) : 1
            const seconds = speed / friction
            const startedAt = performance.now()

            const step = (now: number) => {
                const t = Math.min(Math.max(0, (now - startedAt) / 1000), seconds)
                angle.current = from + direction * (speed * t - (friction * t * t) / 2)
                draw()
                feelPegs(now, speed - friction * t)
                if (t < seconds) {
                    frame.current = window.requestAnimationFrame(step)
                    return
                }
                angle.current = mod(from + direction * distance, TAU)
                peg.current = { index: Math.floor(angle.current / width), at: 0, tilt: 0 }
                if (pointerRef.current) pointerRef.current.style.transform = 'translateX(-50%)'
                draw()
                spinning.current = false
                haptic([18, 50, 30])
                callbacks.current.onSettled()
            }
            window.cancelAnimationFrame(frame.current)
            frame.current = window.requestAnimationFrame(step)
        },
        [draw, feelPegs, reducedMotion, slices.length]
    )

    useImperativeHandle(
        ref,
        () => ({
            spin: () => {
                primeSound()
                launch(MIN_LAUNCH + 3 + randomInt(500) / 100)
            },
        }),
        [launch]
    )

    const angleAt = (event: React.PointerEvent) => {
        const box = event.currentTarget.getBoundingClientRect()
        return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2)
    }

    const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled || spinning.current || drag.current) return
        primeSound()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { id: event.pointerId, last: angleAt(event), samples: [{ at: event.timeStamp, angle: angle.current }] }
    }

    const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const state = drag.current
        if (!state || state.id !== event.pointerId) return
        const next = angleAt(event)
        // Shortest way round, so crossing ±180° does not jump.
        angle.current += mod(next - state.last + Math.PI, TAU) - Math.PI
        state.last = next
        state.samples = [...state.samples.filter((sample) => event.timeStamp - sample.at < 90), { at: event.timeStamp, angle: angle.current }]
        draw()
        feelPegs(performance.now(), 2)
    }

    const onPointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const state = drag.current
        if (!state || state.id !== event.pointerId) return
        drag.current = null
        // Only the last instant counts: holding the wheel still before letting go does not spin it.
        const recent = state.samples.filter((sample) => event.timeStamp - sample.at < 90)
        const elapsed = recent.length > 1 ? (event.timeStamp - recent[0].at) / 1000 : 0
        const velocity = elapsed > 0.008 ? (angle.current - recent[0].angle) / elapsed : 0
        if (event.type === 'pointerup' && !disabled && Math.abs(velocity) > FLICK) launch(velocity)
    }

    return (
        <div className={cn('relative mx-auto aspect-square w-full max-w-[21rem]', className)}>
            <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Ruleta con ${Array.from(new Set(slices.map((slice) => slice.label))).join(', ')}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                className={cn('h-full w-full rounded-full shadow-[0_24px_70px_rgb(0_0_0/0.4)]', disabled ? 'cursor-default' : 'cursor-grab touch-none active:cursor-grabbing')}
            />
            <span
                ref={pointerRef}
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 origin-top drop-shadow-lg"
                style={{ transform: 'translateX(-50%)' }}
            >
                <svg width="30" height="38" viewBox="0 0 30 38">
                    <path d="M15 37L3.2 16.9A12.6 12.6 0 1 1 26.8 16.9Z" fill="rgb(var(--ink))" />
                    <circle cx="15" cy="12.6" r="4.5" fill="rgb(var(--surface-bg))" />
                </svg>
            </span>
        </div>
    )
})
RouletteWheel.displayName = 'RouletteWheel'

// ------------------------------------------------------------ painting

type Rgb = [number, number, number]

/** Theme colours are stored as "r g b" variables on <html>. */
function themeColor(name: string, fallback: Rgb): Rgb {
    const parts = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/[\s,]+/).map(Number)
    return parts.length === 3 && parts.every(Number.isFinite) ? [parts[0], parts[1], parts[2]] : fallback
}

const fromHex = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const css = (color: Rgb, alpha = 1) => `rgb(${color.join(' ')} / ${alpha})`

/** Near-black or white, whichever reads better on `color`. */
function inkOn(color: Rgb): string {
    const [r, g, b] = color.map((value) => {
        const channel = value / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0b0b12' : '#ffffff'
}

function paintFace(face: HTMLCanvasElement, pixels: number, slices: WheelSlice[], fontFamily: string): void {
    face.width = pixels
    face.height = pixels
    const context = face.getContext('2d')
    if (!context || slices.length === 0) return
    const rim = themeColor('--surface-600', [30, 34, 52])
    const ink = themeColor('--ink', [255, 255, 255])
    const tones: Rgb[] = [themeColor('--brand-400', [255, 180, 80]), themeColor('--accent-soft', [140, 160, 255]), ...EXTRA_TONES.map(fromHex)]

    const radius = pixels / 2
    const inner = radius * 0.93
    const width = TAU / slices.length
    context.translate(radius, radius)

    context.beginPath()
    context.arc(0, 0, radius, 0, TAU)
    context.fillStyle = css(rim)
    context.fill()

    slices.forEach((slice, index) => {
        const start = index * width - Math.PI / 2
        const color = tones[slice.tone % tones.length]
        context.beginPath()
        context.moveTo(0, 0)
        context.arc(0, 0, inner, start, start + width)
        context.closePath()
        context.fillStyle = css(color)
        context.fill()
        context.strokeStyle = css(rim)
        context.lineWidth = pixels * 0.007
        context.stroke()

        context.save()
        context.rotate(start + width / 2)
        context.fillStyle = inkOn(color)
        context.textAlign = 'right'
        context.textBaseline = 'middle'
        const room = inner * 0.6
        const size = pixels * 0.052
        context.font = `800 ${size}px ${fontFamily}`
        const measured = context.measureText(slice.label).width
        if (measured > room) context.font = `800 ${Math.max(size * (room / measured), pixels * 0.034)}px ${fontFamily}`
        context.fillText(slice.label, inner * 0.9, 0, room)
        context.restore()
    })

    for (let index = 0; index < slices.length; index += 1) {
        const at = index * width - Math.PI / 2
        context.beginPath()
        context.arc(Math.cos(at) * radius * 0.965, Math.sin(at) * radius * 0.965, pixels * 0.0095, 0, TAU)
        context.fillStyle = css(ink, 0.9)
        context.fill()
    }

    const shine = context.createRadialGradient(0, -radius * 0.06, 0, 0, 0, radius * 0.2)
    shine.addColorStop(0, css(ink, 0.22))
    shine.addColorStop(1, css(ink, 0))
    context.beginPath()
    context.arc(0, 0, radius * 0.17, 0, TAU)
    context.fillStyle = css(rim)
    context.fill()
    context.fillStyle = shine
    context.fill()
}

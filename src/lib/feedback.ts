// ============================================================
// Touch and sound micro-feedback. Everything is synthesised on the device.
// ============================================================
import { storageNamespace } from '@lib/demo/flag'

const SOUND_KEY = `${storageNamespace}:sound`

/** Short vibration on phones that support it (iOS Safari ignores it). */
export function haptic(pattern: number | number[] = 10): void {
    try {
        navigator.vibrate?.(pattern)
    } catch {
        // Not allowed: feedback is optional.
    }
}

export function isSoundOn(): boolean {
    try {
        return window.localStorage.getItem(SOUND_KEY) !== 'off'
    } catch {
        return true
    }
}

export function setSoundOn(on: boolean): void {
    try {
        window.localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
    } catch {
        // Not persisted.
    }
}

let context: AudioContext | null = null
let idleTimer = 0

/** Call it from a tap the first time: browsers only start audio inside a gesture. */
export function primeSound(): AudioContext | null {
    if (!isSoundOn() || typeof AudioContext === 'undefined') return null
    context ??= new AudioContext({ latencyHint: 'interactive' })
    if (context.state === 'suspended') void context.resume().catch(() => undefined)
    // A running context uses battery even in silence: let it sleep after the last sound.
    window.clearTimeout(idleTimer)
    idleTimer = window.setTimeout(() => void context?.suspend().catch(() => undefined), 4000)
    return context
}

function tone(frequency: number, seconds: number, volume: number, type: OscillatorType, delay = 0): void {
    const ctx = primeSound()
    if (!ctx) return
    const start = ctx.currentTime + delay
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, start)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(start)
    oscillator.stop(start + seconds)
}

/** Wooden click of a wheel peg. `strength` 0..1. */
export const playTick = (strength = 1): void => tone(1500 + strength * 500, 0.035, 0.04 + strength * 0.05, 'triangle')

/** Small rising arpeggio: something was unlocked or won. */
export const playUnlock = (): void => [523, 659, 784, 1047].forEach((note, index) => tone(note, 0.22, 0.06, 'sine', index * 0.06))

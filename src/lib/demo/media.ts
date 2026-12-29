// ============================================================
// Demo artwork and music, generated on the device: no files to download,
// nothing stored anywhere and no rights to worry about.
// ============================================================

export interface DemoTrack {
    id: string
    bpm: number
    /** MIDI note of the key. */
    root: number
    /** Chord roots in semitones from the key, one per bar. */
    chords: number[]
    minor: boolean
    lead: 'soft' | 'pluck' | 'square'
    colors: [string, string, string]
    shape: 'sun' | 'waves' | 'blocks' | 'rings'
}

export const DEMO_SECONDS = 48
const RATE = 22_050

export const DEMO_TRACKS: DemoTrack[] = [
    { id: 'persiana', bpm: 96, root: 45, chords: [0, 8, 3, 10], minor: true, lead: 'soft', colors: ['#1c2a6b', '#f2a65a', '#f7e3c4'], shape: 'sun' },
    { id: 'buho', bpm: 118, root: 43, chords: [0, 5, 8, 7], minor: true, lead: 'square', colors: ['#0f3d3e', '#7ce0c3', '#f5f1d8'], shape: 'rings' },
    { id: 'tedebo', bpm: 104, root: 48, chords: [0, 7, 9, 5], minor: false, lead: 'pluck', colors: ['#c8372d', '#ffd23f', '#2b1a3d'], shape: 'blocks' },
    { id: 'trastero', bpm: 124, root: 46, chords: [0, 9, 5, 7], minor: false, lead: 'square', colors: ['#ff7a90', '#3a1c71', '#ffe5a5'], shape: 'waves' },
    { id: 'bizum', bpm: 88, root: 41, chords: [0, 3, 8, 10], minor: true, lead: 'soft', colors: ['#2e1065', '#22d3ee', '#fbcfe8'], shape: 'rings' },
    { id: 'azotea', bpm: 110, root: 50, chords: [0, 5, 7, 5], minor: false, lead: 'pluck', colors: ['#f4a261', '#264653', '#e9f5db'], shape: 'sun' },
    { id: 'novida', bpm: 132, root: 44, chords: [0, 8, 10, 7], minor: true, lead: 'square', colors: ['#d9f24f', '#1b4332', '#ffffff'], shape: 'blocks' },
    { id: 'nevera', bpm: 78, root: 47, chords: [0, 10, 8, 5], minor: true, lead: 'soft', colors: ['#a5c9ff', '#274690', '#f8f9ff'], shape: 'waves' },
]

const shapes: Record<DemoTrack['shape'], (a: string, b: string) => string> = {
    sun: (a, b) => `<circle cx="300" cy="330" r="170" fill="${a}"/><path d="M0 400H600V600H0Z" fill="${b}" opacity=".92"/><path d="M130 440H470M165 480H435M205 520H395" stroke="${a}" stroke-width="14" stroke-linecap="round"/>`,
    rings: (a, b) => `<g fill="none" stroke="${a}" stroke-width="26"><circle cx="390" cy="230" r="70"/><circle cx="390" cy="230" r="150"/><circle cx="390" cy="230" r="230"/><circle cx="390" cy="230" r="310"/></g><circle cx="390" cy="230" r="26" fill="${b}"/>`,
    blocks: (a, b) => `<path d="M60 60H300V300H60Z" fill="${a}"/><circle cx="430" cy="180" r="120" fill="${b}"/><path d="M60 540L300 330L540 540Z" fill="${b}"/><path d="M330 330H540V400H330Z" fill="${a}"/>`,
    waves: (a, b) => `<path d="M0 220C150 120 250 320 400 220S560 160 600 200V600H0Z" fill="${a}"/><path d="M0 360C140 280 260 460 400 360S560 320 600 350V600H0Z" fill="${b}"/><circle cx="450" cy="110" r="52" fill="${b}"/>`,
}

export function demoCover(id: string): string | null {
    const track = DEMO_TRACKS.find((item) => item.id === id)
    if (!track) return null
    const [base, a, b] = track.colors
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="${base}"/>${shapes[track.shape](a, b)}</svg>`
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Renders a short loop-based tune (drums, bass, chords and a melody) as a WAV file. */
function render(track: DemoTrack): Blob {
    const length = DEMO_SECONDS * RATE
    const mix = new Float32Array(length)
    const beat = (60 / track.bpm) * RATE
    const bars = Math.ceil(length / (beat * 4))

    const add = (start: number, seconds: number, volume: number, sample: (t: number, index: number) => number) => {
        const from = Math.floor(start)
        const count = Math.min(Math.floor(seconds * RATE), length - from)
        for (let i = 0; i < count; i += 1) mix[from + i] += sample(i / RATE, i) * volume
    }

    let noise = 0x2f6e2b1
    const random = () => {
        noise ^= noise << 13
        noise ^= noise >>> 17
        noise ^= noise << 5
        return (noise >>> 0) / 0xffffffff
    }

    const third = track.minor ? 3 : 4
    for (let bar = 0; bar < bars; bar += 1) {
        const barStart = bar * beat * 4
        const root = track.root + track.chords[bar % track.chords.length]
        const chord = [0, third, 7, 12].map((step) => hertz(root + 12 + step))
        const barSeconds = (beat * 4) / RATE

        for (const frequency of chord.slice(0, 3)) {
            const w = 2 * Math.PI * frequency
            add(barStart, barSeconds, 0.07, (t) => (Math.sin(w * t) + 0.4 * Math.sin(w * 2.003 * t)) * Math.min(1, t * 6) * Math.min(1, (barSeconds - t) * 6))
        }
        // The first two bars are an intro without rhythm.
        for (let step = 0; step < 8; step += 1) {
            const at = barStart + (step * beat) / 2
            const bass = 2 * Math.PI * hertz(root - 12 + (step === 5 ? 7 : 0))
            if (bar >= 1 && step !== 3) add(at, 0.28, 0.24, (t) => Math.tanh(1.6 * Math.sin(bass * t)) * Math.exp(-t * 7))

            const note = 2 * Math.PI * chord[(step * 3 + bar) % 4] * 2
            const envelope = track.lead === 'soft' ? 4 : 9
            if (bar >= 2 && (step + bar) % 3 !== 0) {
                add(at, 0.4, 0.09, (t) => {
                    const wave = Math.sin(note * t)
                    return (track.lead === 'square' ? Math.tanh(4 * wave) * 0.6 : wave + 0.3 * Math.sin(note * 2 * t)) * Math.exp(-t * envelope)
                })
            }
            if (bar >= 2) add(at + beat / 4, 0.05, 0.05, (t) => (random() * 2 - 1) * Math.exp(-t * 80))
        }
        if (bar >= 1) {
            for (let hit = 0; hit < 4; hit += 1) {
                if (hit % 2 === 0) add(barStart + hit * beat, 0.3, 0.55, (t) => Math.sin(2 * Math.PI * (48 * t + 7 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11))
                else add(barStart + hit * beat, 0.18, 0.2, (t) => (random() * 2 - 1) * Math.exp(-t * 24))
            }
        }
    }

    const data = new DataView(new ArrayBuffer(44 + length * 2))
    const text = (offset: number, value: string) => [...value].forEach((char, index) => data.setUint8(offset + index, char.charCodeAt(0)))
    text(0, 'RIFF')
    data.setUint32(4, 36 + length * 2, true)
    text(8, 'WAVEfmt ')
    data.setUint32(16, 16, true)
    data.setUint16(20, 1, true)
    data.setUint16(22, 1, true)
    data.setUint32(24, RATE, true)
    data.setUint32(28, RATE * 2, true)
    data.setUint16(32, 2, true)
    data.setUint16(34, 16, true)
    text(36, 'data')
    data.setUint32(40, length * 2, true)
    const fade = RATE * 2
    for (let i = 0; i < length; i += 1) {
        const level = Math.tanh(mix[i] * 1.15) * Math.min(1, (length - i) / fade)
        data.setInt16(44 + i * 2, Math.round(level * 30_000), true)
    }
    return new Blob([data.buffer], { type: 'audio/wav' })
}

const urls = new Map<string, string>()

/**
 * `demo:audio/<id>` -> playable URL, rendered the first time it is needed. The id stays in
 * the fragment, so a queue restored after a reload (dead blob URL) can be rendered again.
 */
export async function resolveDemoMedia(path: string): Promise<string | null> {
    const cover = /demo:cover\/([\w-]+)$/.exec(path)
    if (cover) return demoCover(cover[1])

    const photo = /demo:photo\/([\w-]+)$/.exec(path)
    if (photo) return `/demo/${photo[1]}.webp`

    const audio = /demo:audio\/([\w-]+)$/.exec(path)
    const track = audio && DEMO_TRACKS.find((item) => item.id === audio[1])
    if (!track) return /^(data|blob):/.test(path) ? path : null

    let url = urls.get(track.id)
    if (!url) {
        url = `${URL.createObjectURL(render(track))}#demo:audio/${track.id}`
        urls.set(track.id, url)
    }
    return url
}

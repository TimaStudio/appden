// ============================================================
// Spectrum of what is playing, for the visualisers.
//
// The sound NEVER goes through Web Audio: iOS suspends an AudioContext in the background and
// the music would stop on the lock screen. Where the browser offers the standard
// `captureStream()` we listen to a copy; everywhere else the movement is simulated from the
// tempo and the playback position.
// ============================================================
import { playerEngine } from '@features/player/player.engine'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { deriveSongFeatures } from '@features/player/utils/audioUtils'

export type SpectrumSource = 'real' | 'simulated'

const SILENCE_MS = 1500
const MIN_HZ = 45
const MAX_HZ = 13_000

type CapturableElement = HTMLMediaElement & { captureStream?: () => MediaStream }

let users = 0
let context: AudioContext | null = null
let analyser: AnalyserNode | null = null
let bins = new Uint8Array(0)
let stream: MediaStream | null = null
let input: { track: MediaStreamTrack; node: MediaStreamAudioSourceNode } | null = null
/** Running maximum, so quiet songs move as much as loud ones. */
let peak = 90
/** Song whose signal was heard. From then on, silence is part of the song and not a blocked capture. */
let heardSong: string | null = null
let waitingSong: string | null = null
let waitingSince = 0
let simulated: { songId: string; bpm: number; energy: number } | null = null

function connect(): void {
    const media = playerEngine.getMediaElement() as CapturableElement | null
    if (!media?.captureStream || typeof AudioContext === 'undefined') return
    try {
        if (!context || !analyser) {
            context = new AudioContext()
            analyser = context.createAnalyser()
            analyser.fftSize = 2048
            analyser.smoothingTimeConstant = 0.72
            bins = new Uint8Array(analyser.frequencyBinCount)
        }
        if (context.state === 'suspended') void context.resume().catch(() => undefined)
        if (!stream) {
            // Throws while the element plays audio from a server without CORS.
            stream = media.captureStream()
            stream.addEventListener('addtrack', connect)
        }
        const track = stream.getAudioTracks().find((item) => item.readyState === 'live')
        if (!track || track === input?.track) return
        input?.node.disconnect()
        const node = context.createMediaStreamSource(new MediaStream([track]))
        node.connect(analyser)
        input = { track, node }
    } catch {
        // No access to the samples: the simulation takes over.
    }
}

/** Starts listening. Call the returned function when the visualiser stops or goes away. */
export function acquireSpectrum(): () => void {
    users += 1
    waitingSong = null
    if (users === 1) playerEngine.getMediaElement()?.addEventListener('playing', connect)
    connect()

    let released = false
    return () => {
        if (released) return
        released = true
        users -= 1
        if (users > 0) return
        playerEngine.getMediaElement()?.removeEventListener('playing', connect)
        if (context?.state === 'running') void context.suspend().catch(() => undefined)
    }
}

/** Fills `out` with one level per band (0..1, low to high frequencies). */
export function readSpectrum(out: Float32Array): SpectrumSource {
    const song = useAdvancedPlayerStore.getState().currentSong
    const songId = song?.id ?? ''
    const now = performance.now()
    if (waitingSong !== songId) {
        waitingSong = songId
        waitingSince = now
    }

    // The track of a previous song ends when another one loads. If the new one cannot be captured
    // (no CORS), the analyser would keep repeating its last block forever.
    if (input && input.track.readyState !== 'live') {
        input.node.disconnect()
        input = null
    }
    if (analyser && context && input && context.state === 'running') {
        analyser.getByteFrequencyData(bins)
        let loudest = 0
        const perBin = context.sampleRate / analyser.fftSize
        const ratio = MAX_HZ / MIN_HZ
        for (let band = 0; band < out.length; band += 1) {
            const from = Math.floor((MIN_HZ * ratio ** (band / out.length)) / perBin)
            const to = Math.max(from + 1, Math.ceil((MIN_HZ * ratio ** ((band + 1) / out.length)) / perBin))
            let value = 0
            for (let bin = from; bin < to && bin < bins.length; bin += 1) value = Math.max(value, bins[bin])
            // High frequencies carry less energy: lift them a little.
            out[band] = value * (0.82 + (band / out.length) * 0.5)
            loudest = Math.max(loudest, value)
        }
        if (loudest > 4) heardSong = songId
        if (heardSong === songId || now - waitingSince < SILENCE_MS) {
            peak = Math.max(loudest, peak * 0.998, 60)
            for (let band = 0; band < out.length; band += 1) out[band] = Math.min(1, (out[band] / peak) ** 1.6)
            return 'real'
        }
    }

    simulate(out, song)
    return 'simulated'
}

function simulate(out: Float32Array, song: ReturnType<typeof useAdvancedPlayerStore.getState>['currentSong']): void {
    if (!song) {
        out.fill(0)
        return
    }
    if (simulated?.songId !== song.id) {
        const { tempo_bpm, energy } = deriveSongFeatures(song)
        simulated = { songId: song.id, bpm: tempo_bpm, energy }
    }
    const time = playerEngine.getMediaElement()?.currentTime ?? 0
    const beat = (time * simulated.bpm) / 60
    const kick = Math.exp(-5 * (beat % 1))
    const snare = Math.exp(-6 * ((beat + 1) % 2))
    const hat = Math.exp(-5 * ((beat * 2) % 1))
    const drive = 0.62 + simulated.energy * 0.38

    for (let band = 0; band < out.length; band += 1) {
        const position = band / out.length
        const low = Math.max(0, 1 - position * 3.2)
        const high = Math.max(0, position * 1.8 - 0.8)
        const mid = 1 - Math.max(low, high)
        const sway = 0.5 + 0.28 * Math.sin(time * 2.1 + band * 0.55) + 0.22 * Math.sin(time * 3.7 - band * 0.9)
        const hit = low * (0.3 + kick * 0.7) + mid * (0.22 + snare * 0.4) + high * (0.12 + hat * 0.34)
        out[band] = Math.min(1, (hit * 0.72 + sway * 0.3 * (0.5 + mid)) * drive)
    }
}

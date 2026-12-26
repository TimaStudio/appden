import type { PlayerMetrics, PlayerSong } from '@features/player/player.types'
import { coverAt } from '@lib/images'
import { STORAGE_URL } from '@lib/storage/r2'
import { clamp, getBufferedRatio } from '@features/player/utils/audioUtils'

type EngineCallbacks = {
    onMetrics?: (metrics: PlayerMetrics) => void
    onPlaybackState?: (isPlaying: boolean) => void
    onTrackEnded?: () => void
    onError?: (message: string) => void
}

type MediaSessionHandlers = {
    play: () => void
    pause: () => void
    next: () => void
    previous: () => void
}

// 0.1s of silence, used to "unlock" the shared audio element on iOS during the first user gesture.
const SILENT_WAV =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'

/**
 * Single shared HTMLAudioElement. Metrics are pushed from media events
 * (timeupdate/durationchange/progress) instead of a 60fps loop, which keeps
 * React re-renders and battery usage low on phones.
 */
export class AdvancedPlayerEngine {
    private readonly audio: HTMLAudioElement
    private readonly callbacks: EngineCallbacks = {}
    private currentSong: PlayerSong | null = null
    private initialized = false
    private unlocked = false
    /** True while the silent unlock clip owns the element; its events must not reach the store. */
    private unlocking = false
    private playToken = 0
    private mediaHandlers: MediaSessionHandlers | null = null
    /**
     * The visualiser can only read our files if they are requested with CORS, and only browsers
     * with captureStream() need it: Safari never gets the attribute.
     */
    private readonly canCapture = typeof HTMLMediaElement !== 'undefined' && 'captureStream' in HTMLMediaElement.prototype
    /** The server refused a CORS request that worked without it: do not ask again in this session. */
    private corsRefused = false
    /** Reloading the same track without CORS; the reset in between must not reach the store. */
    private retryingWithoutCors = false
    /** Some track did load with CORS, so a later failure is the network and not a refusal. */
    private corsWorked = false
    private requestedStart = 0
    /** Seek waiting for the metadata of the current track. */
    private pendingSeek: (() => void) | null = null

    constructor() {
        this.audio = typeof Audio !== 'undefined' ? new Audio() : ({} as HTMLAudioElement)
        if (typeof Audio === 'undefined') return
        this.audio.preload = 'auto'
        this.audio.setAttribute('playsinline', 'true')
    }

    async initialize(): Promise<void> {
        if (this.initialized || typeof window === 'undefined') return

        this.audio.addEventListener('play', this.handlePlay)
        this.audio.addEventListener('playing', this.handlePlay)
        this.audio.addEventListener('pause', this.handlePause)
        this.audio.addEventListener('ended', this.handleEnded)
        this.audio.addEventListener('error', this.handleError)
        this.audio.addEventListener('loadedmetadata', this.noteCorsWorks)
        for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'progress', 'seeked', 'emptied']) {
            this.audio.addEventListener(event, this.emitMetrics)
        }

        // iOS only allows programmatic playback on an element that was started inside a user gesture.
        const unlock = () => {
            this.unlockAudio()
            window.removeEventListener('pointerdown', unlock, true)
            window.removeEventListener('keydown', unlock, true)
        }
        window.addEventListener('pointerdown', unlock, true)
        window.addEventListener('keydown', unlock, true)

        // iOS drops custom handlers when the page goes to the background: re-apply on return.
        document.addEventListener('visibilitychange', this.applyMediaSessionHandlers)

        this.initialized = true
    }

    setCallbacks(callbacks: EngineCallbacks): void {
        Object.assign(this.callbacks, callbacks)
    }

    setVolume(volume: number): void {
        this.audio.volume = clamp(volume, 0, 1)
    }

    async playSong(song: PlayerSong, startAt = 0): Promise<void> {
        await this.initialize()
        const token = ++this.playToken
        this.unlocking = false
        this.endCorsRetry()
        this.dropPendingSeek()
        this.requestedStart = startAt
        this.currentSong = song
        this.updateMediaSessionMetadata(song)

        // A failed element has to reload even if the URL is the same.
        const sourceChanged = this.audio.getAttribute('src') !== song.audio_url || !!this.audio.error
        if (sourceChanged) {
            this.setRequestMode(song.audio_url)
            this.audio.src = song.audio_url
            this.audio.load()
        }

        if (startAt > 0) {
            this.seekWhenReady(startAt)
        } else if (sourceChanged) {
            try {
                this.audio.currentTime = 0
            } catch {
                // Some browsers throw before metadata is available.
            }
        }

        // play() waits for data by itself; calling it immediately keeps the user-gesture chain on mobile.
        await this.safePlay(token)
    }

    pause(): void {
        this.audio.pause()
    }

    async resume(): Promise<void> {
        await this.initialize()
        if (!this.audio.getAttribute('src')) return
        await this.safePlay(this.playToken)
    }

    seek(time: number): void {
        const duration = this.audio.duration
        if (!Number.isFinite(duration) || duration <= 0) return
        this.audio.currentTime = clamp(time, 0, duration)
        this.emitMetrics()
    }

    /** Read-only access for the visualiser. */
    getMediaElement(): HTMLAudioElement | null {
        return typeof Audio === 'undefined' ? null : this.audio
    }

    getCurrentSong(): PlayerSong | null {
        return this.currentSong
    }

    setUpcomingSong(_song: PlayerSong | null): void {
        // Simplified player: no preload queue deck.
    }

    getCurrentMetrics(): PlayerMetrics {
        return {
            currentTime: this.audio.currentTime || 0,
            duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0,
            buffered: getBufferedRatio(this.audio),
        }
    }

    /**
     * Wires lock-screen / Control Center / headset controls through the Media Session API.
     * WebKit on iOS only honours handlers registered while media is actually playing,
     * so they are re-applied on every 'playing' event, track change and visibility change.
     */
    bindMediaSession(handlers: MediaSessionHandlers): void {
        this.mediaHandlers = handlers
        this.applyMediaSessionHandlers()
    }

    private readonly applyMediaSessionHandlers = () => {
        const handlers = this.mediaHandlers
        if (!handlers || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
        const session = navigator.mediaSession
        const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
            try {
                session.setActionHandler(action, handler)
            } catch {
                // Unsupported action on this browser.
            }
        }
        // iOS shows "±10 s" instead of previous/next track whenever seek handlers exist:
        // clear them first so the Control Center and lock screen show track skipping.
        set('seekbackward', null)
        set('seekforward', null)
        set('play', () => handlers.play())
        set('pause', () => handlers.pause())
        set('previoustrack', () => handlers.previous())
        set('nexttrack', () => handlers.next())
        set('seekto', (details) => {
            if (typeof details.seekTime === 'number') this.seek(details.seekTime)
        })
    }

    destroy(): void {
        this.audio.pause()
        this.audio.removeAttribute('src')
        this.audio.load()
        this.audio.removeEventListener('play', this.handlePlay)
        this.audio.removeEventListener('playing', this.handlePlay)
        this.audio.removeEventListener('pause', this.handlePause)
        this.audio.removeEventListener('ended', this.handleEnded)
        this.audio.removeEventListener('error', this.handleError)
        this.audio.removeEventListener('loadedmetadata', this.noteCorsWorks)
        this.dropPendingSeek()
        document.removeEventListener('visibilitychange', this.applyMediaSessionHandlers)
        this.currentSong = null
        this.initialized = false
    }

    private unlockAudio(): void {
        if (this.unlocked || this.audio.getAttribute('src')) {
            this.unlocked = true
            return
        }
        this.unlocked = true
        this.unlocking = true
        const token = this.playToken
        const previousVolume = this.audio.volume
        this.audio.src = SILENT_WAV
        this.audio.volume = 0
        void this.audio
            .play()
            .then(() => {
                this.audio.pause()
            })
            .catch(() => undefined)
            .finally(() => {
                this.audio.volume = previousVolume
                // Only clean up if no real track started meanwhile.
                if (this.unlocking && token === this.playToken) {
                    this.audio.removeAttribute('src')
                    this.audio.load()
                }
                this.unlocking = false
            })
    }

    private setRequestMode(url: string): void {
        if (!this.canCapture) return
        const useCors = !this.corsRefused && url.startsWith(`${STORAGE_URL}/`)
        if (useCors === this.audio.hasAttribute('crossorigin')) return
        if (useCors) this.audio.crossOrigin = 'anonymous'
        else this.audio.removeAttribute('crossorigin')
    }

    /** Second chance for a track that failed to load with CORS. Returns false if it does not apply. */
    private retryWithoutCors(): boolean {
        if (!this.audio.hasAttribute('crossorigin')) return false
        const token = ++this.playToken
        const wasPlaying = !this.audio.paused
        const position = this.audio.currentTime || this.requestedStart

        this.retryingWithoutCors = true
        this.audio.removeAttribute('crossorigin')
        this.audio.load()
        this.audio.addEventListener('loadedmetadata', this.handleCorsRetryLoaded, { once: true })
        if (position > 0) this.seekWhenReady(position)
        if (wasPlaying) void this.safePlay(token)
        return true
    }

    private readonly handleCorsRetryLoaded = () => {
        this.corsRefused = !this.corsWorked
        this.retryingWithoutCors = false
    }

    private readonly noteCorsWorks = () => {
        if (this.audio.hasAttribute('crossorigin')) this.corsWorked = true
    }

    private endCorsRetry(): void {
        this.retryingWithoutCors = false
        this.audio.removeEventListener('loadedmetadata', this.handleCorsRetryLoaded)
    }

    /** A seek left over from another track would start the next one halfway. */
    private dropPendingSeek(): void {
        if (this.pendingSeek) this.audio.removeEventListener('loadedmetadata', this.pendingSeek)
        this.pendingSeek = null
    }

    private seekWhenReady(time: number): void {
        this.dropPendingSeek()
        const apply = () => {
            this.pendingSeek = null
            const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : time
            this.audio.currentTime = clamp(time, 0, duration)
        }
        if (this.audio.readyState >= 1) {
            apply()
            return
        }
        this.pendingSeek = apply
        this.audio.addEventListener('loadedmetadata', apply, { once: true })
    }

    private async safePlay(token: number): Promise<void> {
        try {
            await this.audio.play()
        } catch (error) {
            // A newer play request superseded this one (AbortError) - nothing to report.
            if (token !== this.playToken) return
            const name = error instanceof DOMException ? error.name : ''
            if (name === 'AbortError') return
            this.callbacks.onPlaybackState?.(false)
            if (name === 'NotAllowedError') {
                this.callbacks.onError?.('Toca reproducir para empezar a escuchar.')
                return
            }
            // NotSupportedError means the source failed to load: the media 'error' event already reported it.
            if (name === 'NotSupportedError') return
            this.callbacks.onError?.('No se pudo reproducir esta canción.')
        }
    }

    private updateMediaSessionMetadata(song: PlayerSong): void {
        if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
        try {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: song.title,
                artist: song.artist_name,
                album: song.album_name ?? 'The Appden',
                artwork: song.cover_url
                    ? [{ src: coverAt(song.cover_url, 480), sizes: '480x480' }]
                    : [{ src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' }],
            })
        } catch {
            // Ignore metadata errors (e.g. invalid artwork URL).
        }
        this.applyMediaSessionHandlers()
    }

    private readonly emitMetrics = () => {
        if (this.unlocking || this.retryingWithoutCors || !this.currentSong) return
        this.callbacks.onMetrics?.(this.getCurrentMetrics())
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
            const { currentTime, duration } = this.getCurrentMetrics()
            if (duration > 0 && currentTime <= duration) {
                try {
                    navigator.mediaSession.setPositionState({ duration, position: currentTime, playbackRate: this.audio.playbackRate || 1 })
                } catch {
                    // Ignore invalid position states.
                }
            }
        }
    }

    private readonly handlePlay = (event?: Event) => {
        if (this.unlocking) return
        this.callbacks.onPlaybackState?.(true)
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'
        if (event?.type === 'playing') this.applyMediaSessionHandlers()
    }

    private readonly handlePause = () => {
        if (this.unlocking) return
        this.callbacks.onPlaybackState?.(false)
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'
    }

    private readonly handleEnded = () => {
        if (this.unlocking || !this.currentSong) return
        this.callbacks.onTrackEnded?.()
    }

    private readonly handleError = () => {
        if (this.unlocking || !this.currentSong || !this.audio.getAttribute('src')) return
        if (this.retryWithoutCors()) return
        this.endCorsRetry()
        this.callbacks.onPlaybackState?.(false)
        this.callbacks.onError?.('No se pudo cargar el audio. Puede que el enlace haya caducado.')
    }
}

export const playerEngine = new AdvancedPlayerEngine()

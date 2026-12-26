import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SkipBack, SkipForward, X } from 'lucide-react'
import { Cover } from '@components/music/Cover'
import { lockScroll, unlockScroll } from '@components/ui/Modal'
import { PlayPauseIcon } from '@components/ui/PlayPauseIcon'
import { getNextIndex } from '@features/player/player.queue'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { AmbientMesh } from '@features/visuals/AmbientMesh'
import { AudioVisualizer } from '@features/visuals/AudioVisualizer'
import { useCoverPalette } from '@features/visuals/coverPalette'
import { usePartyStore } from '@features/visuals/party.store'
import { cn } from '@lib/utils'

const IDLE_MS = 3200

/** Keeps the screen on while mounted. The system drops the lock in the background, so ask again on return. */
function useWakeLock(): void {
    useEffect(() => {
        if (!('wakeLock' in navigator)) return
        let lock: WakeLockSentinel | null = null
        let disposed = false
        const request = async () => {
            if (disposed || document.visibilityState !== 'visible') return
            try {
                const next = await navigator.wakeLock.request('screen')
                if (disposed) void next.release()
                else lock = next
            } catch {
                // Low battery or not allowed: the screen will dim as usual.
            }
        }
        const onVisible = () => void request()
        void request()
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            disposed = true
            document.removeEventListener('visibilitychange', onVisible)
            void lock?.release().catch(() => undefined)
        }
    }, [])
}

/** Full-screen "put it on the TV" view: giant cover, visualiser and what comes next. */
const PartyMode: React.FC = () => {
    const hide = usePartyStore((state) => state.hide)
    const song = useAdvancedPlayerStore((state) => state.currentSong)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const queue = useAdvancedPlayerStore((state) => state.queue)
    const queueIndex = useAdvancedPlayerStore((state) => state.queueIndex)
    const repeatMode = useAdvancedPlayerStore((state) => state.repeatMode)
    const isShuffle = useAdvancedPlayerStore((state) => state.isShuffle)
    const palette = useCoverPalette(song?.cover_url, song?.id)

    const rootRef = useRef<HTMLDivElement | null>(null)
    const coverRef = useRef<HTMLDivElement | null>(null)
    const idleTimer = useRef(0)
    const [awake, setAwake] = useState(true)
    const showControls = awake || !isPlaying

    useWakeLock()

    const wake = useCallback(() => {
        setAwake(true)
        window.clearTimeout(idleTimer.current)
        idleTimer.current = window.setTimeout(() => setAwake(false), IDLE_MS)
    }, [])

    useEffect(() => {
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
        lockScroll()
        rootRef.current?.focus({ preventScroll: true })
        wake()
        return () => {
            window.clearTimeout(idleTimer.current)
            unlockScroll()
            previouslyFocused?.focus({ preventScroll: true })
        }
    }, [wake])

    useEffect(() => {
        if (!song) hide()
    }, [song, hide])

    // Capture phase: these keys must not reach the full player or the player bar underneath.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            wake()
            if (event.ctrlKey || event.metaKey || event.altKey) return
            const player = useAdvancedPlayerStore.getState()
            const root = rootRef.current
            if (event.key === 'Tab' && root) {
                const buttons = Array.from(root.querySelectorAll<HTMLElement>('button'))
                const current = buttons.indexOf(document.activeElement as HTMLElement)
                const next = (current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length
                buttons[current === -1 ? 0 : next]?.focus()
            } else if (event.key === 'Escape') {
                hide()
            } else if (event.key === 'ArrowRight') {
                void player.next()
            } else if (event.key === 'ArrowLeft') {
                void player.previous()
            } else if (event.key === ' ' && !(event.target instanceof HTMLElement && event.target.closest('button'))) {
                if (!event.repeat) void player.togglePlayPause()
            } else {
                return
            }
            event.preventDefault()
            event.stopPropagation()
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
    }, [hide, wake])

    /** The cover breathes with the low end. Written to the element directly: no renders per frame. */
    const pulse = useCallback((level: number) => {
        if (coverRef.current) coverRef.current.style.transform = `scale(${(1 + level * 0.035).toFixed(4)})`
    }, [])

    if (!song) return null

    const nextIndex = isShuffle ? null : getNextIndex(queue, queueIndex, repeatMode, false)
    const nextSong = nextIndex != null && nextIndex !== queueIndex ? queue[nextIndex] : null
    const uploader = song.uploader?.display_name

    return (
        <div
            ref={rootRef}
            role="dialog"
            aria-modal="true"
            aria-label="Modo fiesta"
            tabIndex={-1}
            onPointerMove={wake}
            onPointerDown={wake}
            className={cn('fixed inset-0 z-[118] animate-fade-in select-none overflow-hidden bg-background text-white outline-none', !showControls && 'cursor-none')}
        >
            {palette ? <AmbientMesh colors={palette} playing={isPlaying} intensity="party" /> : null}

            <AudioVisualizer variant="wave" colors={palette} onBeat={pulse} className="absolute inset-x-0 bottom-0 h-[26dvh] opacity-70" />

            <div className="relative flex h-full flex-col items-center justify-center gap-[4dvh] px-6 pb-[calc(env(safe-area-inset-bottom)+8rem)] pt-[calc(env(safe-area-inset-top)+4rem)] landscape:flex-row landscape:gap-[5vw] landscape:px-[6vw] landscape:pb-[calc(env(safe-area-inset-bottom)+5rem)]">
                <div ref={coverRef} className="w-[min(78vw,44dvh)] shrink-0 will-change-transform landscape:w-[min(42vw,62dvh)]">
                    <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                            key={song.id}
                            initial={{ opacity: 0, scale: 0.92 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.04 }}
                            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
                        >
                            <Cover
                                src={song.cover_url}
                                alt=""
                                seed={song.id}
                                sizes="(orientation: landscape) 42vw, 78vw"
                                className="aspect-square w-full rounded-[clamp(1.25rem,3vmin,2.5rem)] shadow-[0_40px_120px_rgba(0,0,0,0.55)]"
                                iconClassName="h-1/4 w-1/4"
                            />
                        </motion.div>
                    </AnimatePresence>
                </div>

                <div className="w-full min-w-0 text-center landscape:flex-1 landscape:text-left">
                    <h2 className="truncate-2 break-words pb-[0.08em] font-headline text-[clamp(1.9rem,6.4vmin,6rem)] font-extrabold leading-[1.05] tracking-tight">{song.title}</h2>
                    <p className="mt-[1.2dvh] truncate text-[clamp(1.1rem,3.2vmin,2.6rem)] text-white/75">{song.artist_name}</p>
                    {uploader ? <p className="mt-[0.6dvh] truncate text-[clamp(0.9rem,2vmin,1.5rem)] text-white/60">La ha traído {uploader}</p> : null}

                    {nextSong ? (
                        <div className="mx-auto mt-[4dvh] flex max-w-md items-center gap-3 text-left landscape:mx-0">
                            <Cover src={nextSong.cover_url} alt="" seed={nextSong.id} sizes="64px" className="h-14 w-14 rounded-xl" />
                            <p className="min-w-0">
                                <span className="block text-sm text-white/60">A continuación</span>
                                <span className="block truncate text-base font-semibold">{nextSong.title}</span>
                                <span className="block truncate text-sm text-white/60">{nextSong.artist_name}</span>
                            </p>
                        </div>
                    ) : null}
                </div>
            </div>

            <div className={cn('transition-opacity duration-500', showControls ? 'opacity-100' : 'pointer-events-none opacity-0')}>
                <button
                    type="button"
                    onClick={hide}
                    className="icon-btn absolute right-[calc(env(safe-area-inset-right)+1rem)] top-[calc(env(safe-area-inset-top)+1rem)] !h-12 !w-12 bg-surface-600/70 text-white"
                    aria-label="Salir del modo fiesta"
                >
                    <X className="h-6 w-6" />
                </button>
                <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] flex justify-center">
                    <div className="flex items-center gap-3 rounded-full border border-white/10 bg-surface-600/80 px-3 py-2 backdrop-blur-xl">
                        <button type="button" onClick={() => void useAdvancedPlayerStore.getState().previous()} className="icon-btn !h-12 !w-12 text-white" aria-label="Anterior">
                            <SkipBack className="h-6 w-6 fill-current" />
                        </button>
                        <button
                            type="button"
                            onClick={() => void useAdvancedPlayerStore.getState().togglePlayPause()}
                            className="player-play grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-300 to-brand-500 text-on-brand transition-transform duration-150 active:scale-95"
                            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                        >
                            <PlayPauseIcon playing={isPlaying} className="h-6 w-6" />
                        </button>
                        <button type="button" onClick={() => void useAdvancedPlayerStore.getState().next()} className="icon-btn !h-12 !w-12 text-white" aria-label="Siguiente">
                            <SkipForward className="h-6 w-6 fill-current" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default PartyMode

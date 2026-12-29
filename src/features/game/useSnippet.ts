import { useCallback, useEffect, useRef, useState } from 'react'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { STORAGE_BUCKETS, getStorageUrl } from '@lib/firebase/client'
import type { Round } from '@features/game/quiz'

type Status = 'idle' | 'loading' | 'playing' | 'error'

/** Plays a few seconds of a song with its own audio element, so the queue of the player is not touched. */
export function useSnippet(round: Round | undefined) {
    const audio = useRef<HTMLAudioElement | null>(null)
    const frame = useRef(0)
    const [status, setStatus] = useState<Status>('idle')
    /** Seconds heard in the current go. */
    const [heard, setHeard] = useState(0)

    const stop = useCallback(() => {
        cancelAnimationFrame(frame.current)
        audio.current?.pause()
        setStatus((current) => (current === 'error' ? current : 'idle'))
    }, [])

    useEffect(() => {
        const element = new Audio()
        element.preload = 'auto'
        audio.current = element
        return () => {
            cancelAnimationFrame(frame.current)
            element.pause()
            element.removeAttribute('src')
            element.load()
            audio.current = null
        }
    }, [])

    // The address is ready before the tap: phones only allow sound inside the gesture.
    const songId = round?.song.id
    const [url, setUrl] = useState<string | null>(null)
    const [attempt, setAttempt] = useState(0)
    useEffect(() => {
        setUrl(null)
        setHeard(0)
        setStatus('idle')
        if (!round) return
        let current = true
        getStorageUrl(STORAGE_BUCKETS.SONGS, round.song.audio_url)
            .catch(() => null)
            .then((address) => {
                if (!current) return
                if (!address) return setStatus('error')
                setUrl(address)
                if (audio.current) audio.current.src = address
            })
        return () => {
            current = false
        }
         
    }, [songId, attempt])

    const play = useCallback(
        (seconds: number) => {
            const element = audio.current
            if (!element || !url || !round) return
            useAdvancedPlayerStore.getState().pause()
            cancelAnimationFrame(frame.current)
            setStatus('loading')
            setHeard(0)

            const seek = () => {
                const length = Number.isFinite(element.duration) ? element.duration : round.song.duration_seconds ?? 0
                element.currentTime = Math.max(0, Math.min(length * round.start, length - 11))
            }
            const from = () => element.currentTime
            let begin: number | null = null
            element.muted = true
            const follow = () => {
                if (audio.current !== element) return
                if (!element.seeking && !element.paused && element.readyState >= 3 && element.duration) {
                    if (begin === null) {
                        begin = from()
                        element.muted = false
                        setStatus('playing')
                    }
                    const elapsed = from() - begin
                    setHeard(Math.min(elapsed, seconds))
                    if (elapsed >= seconds || element.ended) {
                        element.pause()
                        setStatus('idle')
                        return
                    }
                }
                frame.current = requestAnimationFrame(follow)
            }

            if (element.readyState >= 1) seek()
            else element.addEventListener('loadedmetadata', seek, { once: true })
            element.play().then(
                () => {
                    frame.current = requestAnimationFrame(follow)
                },
                () => setStatus('error')
            )
        },
        [round, url]
    )

    const retry = useCallback(() => setAttempt((value) => value + 1), [])
    return { status, heard, ready: !!url, play, stop, retry }
}

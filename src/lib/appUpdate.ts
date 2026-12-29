import { useAdvancedPlayerStore } from '@features/player/player.store'

const CHECK_EVERY_MS = 30 * 60_000
const RETRY_MS = 5_000

/** Reloading now would not cut a song, a queue or something half written. */
function isGoodMoment(): boolean {
    const { currentSong, isPlaying } = useAdvancedPlayerStore.getState()
    if (isPlaying || (currentSong && !document.hidden)) return false
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return false
    return !Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input[type="text"], input[type="email"], input[type="password"]')).some((field) => field.value !== field.defaultValue)
}

/** Shows new versions without anybody having to close the app (public/update-sw.js sends the notice). */
export function watchForUpdates(): void {
    if (!('serviceWorker' in navigator)) return
    let isWaiting = false
    let checkedAt = Date.now()

    const tryReload = () => {
        if (isWaiting && isGoodMoment()) window.location.reload()
    }

    navigator.serviceWorker.addEventListener('message', (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type !== 'appden:updated') return
        event.ports[0]?.postMessage('ok')
        if (isWaiting) return
        isWaiting = true
        tryReload()
        window.setInterval(tryReload, RETRY_MS)
    })

    document.addEventListener('visibilitychange', () => {
        tryReload()
        // An installed app can stay open for days: look for news when it comes back.
        if (document.hidden || Date.now() - checkedAt < CHECK_EVERY_MS) return
        checkedAt = Date.now()
        void navigator.serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => undefined)
    })
}

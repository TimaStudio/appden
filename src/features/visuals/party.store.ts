import { create } from 'zustand'

interface PartyState {
    open: boolean
    /** Call it straight from the tap: browsers only allow full screen inside a gesture. */
    show: () => void
    hide: () => void
}

/** True when full screen was started by the party mode (and is ours to end). */
let ownsFullscreen = false

function onFullscreenChange(): void {
    // Escape, or the system gesture, leaves full screen without telling the page.
    if (document.fullscreenElement) return
    document.removeEventListener('fullscreenchange', onFullscreenChange)
    if (!ownsFullscreen) return
    ownsFullscreen = false
    usePartyStore.setState({ open: false })
}

export const usePartyStore = create<PartyState>((set, get) => ({
    open: false,

    show: () => {
        if (get().open) return
        set({ open: true })
        // iPhone has no full screen for pages: the overlay fills the window instead.
        const root = document.documentElement
        if (document.fullscreenElement || typeof root.requestFullscreen !== 'function') return
        root.requestFullscreen({ navigationUI: 'hide' }).then(
            () => {
                if (!get().open) {
                    void document.exitFullscreen().catch(() => undefined)
                    return
                }
                ownsFullscreen = true
                document.addEventListener('fullscreenchange', onFullscreenChange)
            },
            () => undefined
        )
    },

    hide: () => {
        set({ open: false })
        if (!ownsFullscreen) return
        ownsFullscreen = false
        document.removeEventListener('fullscreenchange', onFullscreenChange)
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    },
}))

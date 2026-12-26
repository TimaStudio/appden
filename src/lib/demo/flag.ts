// ============================================================
// Demo mode switch. `/demo` turns it on for this tab only: sample data, no
// account, and Firebase is shut down so nothing real can be read or written.
// Evaluated before anything else imports Firebase or the persisted stores.
// ============================================================

const FLAG = 'appden:demo'
export const DEMO_PATH = '/demo'

function detect(): boolean {
    if (typeof window === 'undefined') return false
    try {
        if (window.location.pathname.replace(/\/+$/, '') === DEMO_PATH) {
            window.sessionStorage.setItem(FLAG, '1')
            window.history.replaceState(null, '', '/')
        }
        return window.sessionStorage.getItem(FLAG) === '1'
    } catch {
        return false
    }
}

export const DEMO: boolean = detect()

/** Prefix for anything kept on the device, so the demo never touches the real session. */
export const storageNamespace = DEMO ? 'appden:demo' : 'appden'

/** Demo data disappears with the tab. */
export const deviceStorage = (): Storage => (DEMO ? window.sessionStorage : window.localStorage)

export function enterDemo(): void {
    window.location.assign(DEMO_PATH)
}

export function exitDemo(): void {
    try {
        for (const key of Object.keys(window.sessionStorage)) {
            if (key.startsWith(FLAG)) window.sessionStorage.removeItem(key)
        }
    } catch {
        // Storage blocked: the reload below is enough.
    }
    window.location.assign('/')
}

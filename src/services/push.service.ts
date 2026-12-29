// ============================================================
// Web Push on this device. Subscriptions and delivery live in the
// appden-storage Worker; on iPhone it needs iOS 16.4+ and the app
// added to the home screen.
// ============================================================
import { auth } from '@lib/firebase/client'
import { STORAGE_URL } from '@lib/storage/r2'

export type PushStatus =
    | 'on'
    | 'off'
    | 'denied'
    /** iPhone/iPad opened in the browser: push only exists in the installed app. */
    | 'needs-install'
    | 'unsupported'

export type PushEvent = 'song' | 'post' | 'debt' | 'debt_paid' | 'playlist' | 'chronicle'

async function api<T>(path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown): Promise<T> {
    const token = await auth.currentUser?.getIdToken()
    if (!token) throw new Error('Necesitas iniciar sesión.')
    const response = await fetch(`${STORAGE_URL}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        // Lets a notification go out even if the screen is closed right after posting.
        keepalive: true,
    })
    const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
    if (!response.ok || !data) throw new Error(data?.error ?? 'El servidor de avisos no responde.')
    return data
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () =>
    window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const hasPushApis = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function registration(): Promise<ServiceWorkerRegistration> {
    // Signing out removes the service worker; put it back if the page was not reloaded since.
    if (import.meta.env.PROD && !(await navigator.serviceWorker.getRegistration())) {
        await navigator.serviceWorker.register('/sw.js')
    }
    const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000)),
    ])
    if (!ready) throw new Error('La app todavía se está instalando. Ciérrala, ábrela y vuelve a probar.')
    return ready
}

async function currentSubscription(): Promise<PushSubscription | null> {
    if (!hasPushApis()) return null
    const worker = await navigator.serviceWorker.getRegistration()
    return (await worker?.pushManager.getSubscription()) ?? null
}

let serverKey: Promise<string | null> | null = null

/** VAPID public key of the server (fetched ahead so the permission tap is not delayed). */
function fetchServerKey(): Promise<string | null> {
    serverKey ??= api<{ key: string | null }>('/push/key', 'GET').then(
        (data) => data.key,
        (error) => {
            serverKey = null
            throw error
        }
    )
    return serverKey
}

function keyBytes(value: string) {
    const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '='))
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
    return bytes
}

const save = (subscription: PushSubscription) => api<{ ok: true }>('/push/subscribe', 'POST', subscription.toJSON())

export const pushService = {
    prepare(): void {
        void fetchServerKey().catch(() => undefined)
    },

    async status(): Promise<PushStatus> {
        if (isIos() && !isInstalled()) return 'needs-install'
        if (!hasPushApis()) return 'unsupported'
        if (Notification.permission === 'denied') return 'denied'
        if (Notification.permission !== 'granted') return 'off'
        return (await currentSubscription()) ? 'on' : 'off'
    },

    /** Must be called from a tap: iOS only shows the permission prompt then. */
    async enable(): Promise<PushStatus> {
        if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'denied' : 'off'
        const key = await fetchServerKey()
        if (!key) throw new Error('Las notificaciones todavía no están configuradas en el servidor.')
        const worker = await registration()
        const options = { userVisibleOnly: true, applicationServerKey: keyBytes(key) }
        let subscription: PushSubscription
        try {
            subscription = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe(options))
        } catch {
            // A subscription made with an old server key blocks the new one.
            await (await worker.pushManager.getSubscription())?.unsubscribe()
            subscription = await worker.pushManager.subscribe(options)
        }
        await save(subscription)
        return 'on'
    },

    /** Re-registers this device for whoever is signed in (run once per session). */
    async sync(): Promise<void> {
        const subscription = await currentSubscription()
        if (subscription && Notification.permission === 'granted') await save(subscription)
    },

    async disable(): Promise<void> {
        const subscription = await currentSubscription()
        if (!subscription) return
        await api('/push/subscribe', 'DELETE', { endpoint: subscription.endpoint }).catch(() => undefined)
        await subscription.unsubscribe()
    },

    async test(): Promise<number> {
        await this.sync()
        return (await api<{ delivered: number }>('/push/test', 'POST', {})).delivered
    },

    /** Tells the server about something just created; it decides who gets it. Best effort. */
    notify(kind: PushEvent, id: string): void {
        void api('/push/notify', 'POST', { kind, id }).catch((error) => console.warn('[Push] No se pudo avisar:', error))
    },
}

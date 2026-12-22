// Web Push handlers, imported by the generated service worker (see vite.config.ts).
self.addEventListener('push', (event) => {
    let data = {}
    try {
        data = event.data ? event.data.json() : {}
    } catch {
        data = { body: event.data ? event.data.text() : '' }
    }
    // iOS revokes the subscription of a web app that receives a push without showing it.
    event.waitUntil(
        self.registration.showNotification(data.title || 'The Appden', {
            body: data.body || '',
            icon: '/icons/icon-192x192.png',
            badge: '/icons/icon-192x192.png',
            tag: data.tag,
            data: { url: data.url || '/notifications' },
        })
    )
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const url = event.notification.data?.url || '/notifications'
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
            const open = windows[0]
            if (!open) return self.clients.openWindow(url)
            await open.focus()
            // The app navigates itself, so the song that is playing keeps playing.
            open.postMessage({ type: 'appden:navigate', url })
        })
    )
})

// Runs inside the generated service worker (see `importScripts` in vite.config.ts).
// The worker downloads each new version on its own, but the open page keeps showing the old one
// until it reloads. When a new version takes over, tell every open page.
let isUpdate = false

self.addEventListener('install', () => {
    // Nothing active before means first visit: that page is already up to date.
    isUpdate = Boolean(self.registration.active)
})

/** Pages that know how to update answer and choose their moment. */
function askToUpdate(client) {
    return new Promise((resolve) => {
        const channel = new MessageChannel()
        const timer = setTimeout(() => resolve(false), 2500)
        channel.port1.onmessage = () => {
            clearTimeout(timer)
            resolve(true)
        }
        client.postMessage({ type: 'appden:updated' }, [channel.port2])
    })
}

async function refreshPages() {
    const pages = await self.clients.matchAll({ type: 'window' })
    await Promise.all(
        pages.map(async (page) => {
            // Versions from before this file never answer: reload them from here.
            if (!(await askToUpdate(page))) await page.navigate(page.url).catch(() => undefined)
        })
    )
}

self.addEventListener('activate', () => {
    // Not in waitUntil: the reload needs this worker already active, and would wait for itself.
    if (isUpdate) setTimeout(() => void refreshPages(), 300)
})

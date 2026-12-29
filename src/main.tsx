import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './styles/theme-scales.css'
import './styles/globals.css'
import './styles/themes.css'
import { watchForUpdates } from './lib/appUpdate'
import { DEMO } from './lib/demo/flag'
import { initTheme } from './lib/theme/engine'

initTheme()
if (import.meta.env.PROD) watchForUpdates()

// The dev server never uses the PWA service worker. A worker left behind by `npm run preview`
// on the same origin (port 4173) would keep serving the old cached build, so drop it.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.getRegistrations().then(async (registrations) => {
        if (registrations.length === 0) return
        await Promise.all(registrations.map((registration) => registration.unregister()))
        if ('caches' in window) {
            const keys = await caches.keys()
            await Promise.all(keys.map((key) => caches.delete(key)))
        }
        if (navigator.serviceWorker.controller) window.location.reload()
    })
}

async function start(): Promise<void> {
    // The sample data has to be in place before any page asks for it.
    if (DEMO) await import('./lib/demo/boot')
    ReactDOM.createRoot(document.getElementById('root')!).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>
    )
}

void start()

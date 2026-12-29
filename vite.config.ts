import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
            // The emulator build (local tests) needs no service worker.
            disable: !!process.env.VITE_EMULATOR_HOST,
            registerType: 'autoUpdate',
            includeAssets: ['icons/icon.svg', 'apple-touch-icon.png', 'masked-icon.svg'],
            manifest: {
                name: 'The Appden',
                short_name: 'Appden',
                description: 'La música que hace el grupo, sus planes y sus cuentas.',
                theme_color: '#d9dad6',
                background_color: '#d9dad6',
                display: 'standalone',
                orientation: 'portrait',
                scope: '/',
                start_url: '/',
                icons: [
                    {
                        src: 'icons/icon-192x192.png',
                        sizes: '192x192',
                        type: 'image/png',
                    },
                    {
                        src: 'icons/icon-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                    },
                    {
                        src: 'icons/icon-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'any maskable',
                    },
                ],
            },
            workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
                // The demo is only downloaded by whoever opens it.
                globIgnores: ['**/node_modules/**/*', '**/boot-*.js'],
                // Web Push handlers (public/push-sw.js) and the update notice (public/update-sw.js) run inside the generated worker.
                importScripts: ['push-sw.js', 'update-sw.js'],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                runtimeCaching: [
                    {
                        // Covers and avatars from the R2 Worker. The signature in the query string
                        // changes daily, so match ignoring it: the same image is never downloaded twice.
                        // CORS-mode requests (colour extraction) are left to the network to avoid opaque-response clashes.
                        urlPattern: ({ url, request }: { url: URL; request: Request }) =>
                            request.destination === 'image' &&
                            request.mode !== 'cors' &&
                            /^\/f\/(covers|avatars)\//.test(url.pathname),
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'appden-images',
                            expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 },
                            cacheableResponse: { statuses: [0, 200] },
                            plugins: [
                                {
                                    // Drop the daily signature but keep the size (`w`).
                                    cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
                                        const url = new URL(request.url)
                                        url.searchParams.delete('e')
                                        url.searchParams.delete('s')
                                        return url.href
                                    },
                                },
                            ],
                        },
                    },
                    {
                        // Theme fonts (Google Fonts): stylesheet and font files, kept for offline use.
                        urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'appden-theme-fonts',
                            expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
                            cacheableResponse: { statuses: [0, 200] },
                        },
                    },
                    {
                        // Firebase Auth and Firestore must always hit the network.
                        urlPattern: /^https:\/\/(firestore|identitytoolkit|securetoken)\.googleapis\.com\/.*/i,
                        handler: 'NetworkOnly',
                    },
                ],
                // The application shell must handle navigations. Using
                // offline.html here makes every route render the offline page.
                navigateFallback: '/index.html',
                navigateFallbackDenylist: [/^\/api/],
            },
            devOptions: {
                enabled: false, // Disabled in dev - we don't need PWA during development
            },
        }),
    ],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
            '@app': path.resolve(__dirname, './src/app'),
            '@components': path.resolve(__dirname, './src/components'),
            '@features': path.resolve(__dirname, './src/features'),
            '@hooks': path.resolve(__dirname, './src/hooks'),
            '@lib': path.resolve(__dirname, './src/lib'),
            '@pages': path.resolve(__dirname, './src/pages'),
            '@services': path.resolve(__dirname, './src/services'),
            '@types': path.resolve(__dirname, './src/types'),
            '@styles': path.resolve(__dirname, './src/styles'),
        },
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    react: ['react', 'react-dom', 'react-router-dom'],
                    firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
                    forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
                    query: ['@tanstack/react-query'],
                    motion: ['framer-motion'],
                    icons: ['lucide-react'],
                },
            },
        },
    },
})

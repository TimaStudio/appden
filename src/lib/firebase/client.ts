import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, terminate } from 'firebase/firestore'
import { DEMO } from '@lib/demo/flag'
import { configureR2Auth, keyFromR2Url, r2Bucket, signR2Key, type StorageBucketApi } from '@lib/storage/r2'

// Firebase web config is public by design (access is enforced by Auth + security rules),
// so the production project is the default; env vars override it.
const env = (name: string, fallback: string): string => ((import.meta.env[name] as string | undefined) ?? '').trim() || fallback

const firebaseConfig = {
    apiKey: env('VITE_FIREBASE_API_KEY', 'AIzaSyCfbROCHfExjkE2ceAUQif0O4ll84VIKn0'),
    authDomain: env('VITE_FIREBASE_AUTH_DOMAIN', 'appdenski.firebaseapp.com'),
    projectId: env('VITE_FIREBASE_PROJECT_ID', 'appdenski'),
    messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID', '605870234772'),
    appId: env('VITE_FIREBASE_APP_ID', '1:605870234772:web:953f59e6b2481a5354e881'),
}
// The demo uses its own app name: it never sees the session saved in this browser.
const firebaseApp = DEMO ? initializeApp(firebaseConfig, 'demo') : initializeApp(firebaseConfig)

export const auth = getAuth(firebaseApp)
auth.languageCode = 'es'
export const db = getFirestore(firebaseApp)
// In the demo any read or write fails on the device instead of reaching the project.
if (DEMO) void terminate(db)

// Local end-to-end testing: `VITE_EMULATOR_HOST=127.0.0.1` with `npm run dev` or `vite build --mode emulator`. Never in the production build.
if ((import.meta.env.DEV || import.meta.env.MODE === 'emulator') && import.meta.env.VITE_EMULATOR_HOST) {
    const host = import.meta.env.VITE_EMULATOR_HOST as string
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, host, 8399)
}

configureR2Auth(async () => (auth.currentUser ? auth.currentUser.getIdToken() : null))

/** File storage: Cloudflare R2 behind the appden-storage Worker. */
export const storage = {
    from(bucket: string): StorageBucketApi {
        return r2Bucket(bucket)
    },
}

export const STORAGE_BUCKETS = {
    AVATARS: 'avatars',
    COVERS: 'covers',
    SONGS: 'songs',
    FILES: 'files',
} as const

/** The Worker's URLs carry their expiry (`?e=`, over a day ahead): reuse them until an hour before. */
function cacheUntil(url: string): number {
    const expires = Number(/[?&]e=(\d+)/.exec(url)?.[1])
    return expires ? expires * 1000 - 3_600_000 : Date.now() + 50 * 60_000
}
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()
const signedUrlInflight = new Map<string, Promise<string | null>>()

/** Drops cached signed URLs (e.g. after logout or when a file is replaced). */
export function clearSignedUrlCache(bucket?: string, path?: string): void {
    if (!bucket) {
        signedUrlCache.clear()
        return
    }
    for (const key of Array.from(signedUrlCache.keys())) {
        if (key.startsWith(`${bucket}:`) && (!path || key.includes(path))) signedUrlCache.delete(key)
    }
}

let demoMedia: ((path: string) => Promise<string | null>) | null = null

/** Demo mode generates its own covers and songs. */
export function provideDemoMedia(resolver: (path: string) => Promise<string | null>): void {
    demoMedia = resolver
}

/**
 * Signed URL for `<bucket>/<path>` in R2. External http(s) URLs are returned as is.
 * Results are cached and concurrent requests for the same object are de-duplicated.
 */
export async function getStorageUrl(bucket: string, path: string | null | undefined): Promise<string | null> {
    const raw = path?.trim()
    if (!raw) return null
    if (demoMedia) return demoMedia(raw)

    const r2Key = keyFromR2Url(raw, bucket)
    if (!r2Key && /^https?:\/\//i.test(raw)) return raw
    const normalized = (r2Key ?? raw).replace(/^\/+/, '')

    const cacheKey = `${bucket}:${normalized}`
    const cached = signedUrlCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) return cached.url

    const inflight = signedUrlInflight.get(cacheKey)
    if (inflight) return inflight

    const request = signR2Key(`${bucket}/${normalized}`)
        .then((url) => {
            if (url) signedUrlCache.set(cacheKey, { url, expiresAt: cacheUntil(url) })
            return url
        })
        .finally(() => {
            signedUrlInflight.delete(cacheKey)
        })
    signedUrlInflight.set(cacheKey, request)
    return request
}

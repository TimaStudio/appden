// How full the bucket is (R2 free plan: 10 GB).
import type { Env } from './shared'

const LIMIT_BYTES = 10_000_000_000
const CACHE_MS = 5 * 60_000
const CATEGORIES = ['songs', 'covers', 'avatars', 'files', 'reports'] as const

export interface Usage {
    limitBytes: number
    totalBytes: number
    objects: number
    categories: Record<string, { bytes: number; objects: number }>
    measuredAt: string
}

let cache: { usage: Usage; until: number } | null = null

export async function storageUsage(env: Env): Promise<Usage> {
    if (cache && cache.until > Date.now()) return cache.usage

    const categories: Usage['categories'] = Object.fromEntries([...CATEGORIES, 'other'].map((name) => [name, { bytes: 0, objects: 0 }]))
    let totalBytes = 0
    let objects = 0
    let cursor: string | undefined
    do {
        const page = await env.BUCKET.list({ cursor, limit: 1000 })
        for (const object of page.objects) {
            const prefix = object.key.split('/')[0]
            const category = categories[(CATEGORIES as readonly string[]).includes(prefix) ? prefix : 'other']
            category.bytes += object.size
            category.objects += 1
            totalBytes += object.size
            objects += 1
        }
        cursor = page.truncated ? page.cursor : undefined
    } while (cursor)

    const usage = { limitBytes: LIMIT_BYTES, totalBytes, objects, categories, measuredAt: new Date().toISOString() }
    cache = { usage, until: Date.now() + CACHE_MS }
    return usage
}

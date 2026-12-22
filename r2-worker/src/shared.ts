// Types and small helpers shared by the Worker modules.

interface R2Range {
    offset?: number
    length?: number
    suffix?: number
}

export interface R2ObjectLike {
    key: string
    size: number
    httpEtag: string
    uploaded: Date
    range?: R2Range
    body?: ReadableStream
    writeHttpMetadata(headers: Headers): void
    text?(): Promise<string>
}

export interface R2BucketLike {
    get(key: string, options?: { range?: Headers | R2Range; onlyIf?: Headers }): Promise<R2ObjectLike | null>
    head(key: string): Promise<R2ObjectLike | null>
    put(key: string, value: ReadableStream | ArrayBuffer | string | null, options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }): Promise<unknown>
    delete(keys: string | string[]): Promise<void>
    list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{ objects: Array<{ key: string; size: number }>; truncated: boolean; cursor?: string }>
}

export interface Env {
    BUCKET: R2BucketLike
    /** Firebase project id: ID tokens must be issued for it. */
    FIREBASE_PROJECT_ID: string
    /** HMAC secret for signed download URLs (any long random string). */
    SIGNING_SECRET: string
    /** Comma separated list of allowed origins, or "*". */
    ALLOWED_ORIGINS?: string
    /** Max upload size in MB (default 60). */
    MAX_UPLOAD_MB?: string
    /** Web Push (VAPID) key pair, base64url. Set as secrets with `npm run push:setup`. */
    VAPID_PUBLIC_KEY?: string
    VAPID_PRIVATE_KEY?: string
    /** Contact URL sent to the push services. */
    VAPID_SUBJECT?: string
}

export interface ExecutionContextLike {
    waitUntil(promise: Promise<unknown>): void
}

export class HttpError extends Error {
    status: number

    constructor(status: number, message: string) {
        super(message)
        this.status = status
    }
}

export function json(body: unknown, status: number, cors: Headers): Response {
    const headers = new Headers(cors)
    headers.set('content-type', 'application/json; charset=utf-8')
    return new Response(JSON.stringify(body), { status, headers })
}

export function base64Url(bytes: Uint8Array): string {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function bytesFromBase64Url(value: string): Uint8Array {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

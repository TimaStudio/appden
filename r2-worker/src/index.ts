// ============================================================
// The Appden — media storage on Cloudflare R2 (zero egress fees).
//
// Firebase keeps auth and the database; every file (audio, covers,
// avatars, documents, receipts) lives in one R2 bucket under the key
// `<bucket>/<path>`, the same path stored in Firestore.
//
//   POST   /sign            {keys: string[]}  (Bearer <Firebase ID token>) → signed GET URLs
//   GET    /f/<key>?e=&s=   signed download, supports Range (audio seeking on iOS)
//   PUT    /f/<key>         upload            (Bearer <Firebase ID token>)
//   DELETE /f/<key>         delete            (Bearer <Firebase ID token>)
//   GET    /usage           how full the bucket is
//   *      /push/…          Web Push subscriptions and notifications
//
// Covers also accept `&w=160|480|1024` on a signed URL to get a smaller copy.
// ============================================================

import { getDocument } from './firestore'
import { notify, removeSubscription, saveSubscription, sendTest } from './notify'
import { base64Url, bytesFromBase64Url, HttpError, json, type Env, type ExecutionContextLike, type R2ObjectLike } from './shared'
import { storageUsage } from './usage'

/** The only key prefixes that can be read or written through `/f/`. */
const MEDIA_BUCKETS = new Set(['songs', 'covers', 'files', 'avatars', 'reports'])
const GROUP_BUCKETS = new Set(['songs', 'covers', 'files'])
const VARIANT_WIDTHS = ['160', '480', '1024']
// Group ids: imported UUIDs and new Firestore-style random ids.
const GROUP_ID_RE = /^[0-9A-Za-z-]{16,40}$/
const DAY = 86_400

// Per-isolate caches (Workers reuse isolates between requests).
const tokenCache = new Map<string, { userId: string; until: number }>()
const memberCache = new Map<string, { ok: Promise<boolean>; until: number }>()
let jwksCache: { keys: JsonWebKey[]; until: number } | null = null

export default {
    async fetch(request: Request, env: Env, ctx: ExecutionContextLike): Promise<Response> {
        const url = new URL(request.url)
        const cors = corsHeaders(request, env)

        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

        try {
            if (url.pathname === '/health') return json({ ok: true }, 200, cors)

            if (url.pathname === '/sign' && request.method === 'POST') return await handleSign(request, env, cors)

            if (url.pathname === '/usage' && request.method === 'GET') return await handleUsage(request, env, cors)

            if (url.pathname.startsWith('/push/')) return await handlePush(request, env, ctx, cors, url.pathname)

            if (url.pathname.startsWith('/f/')) {
                const key = decodeKey(url.pathname.slice(3))
                if (!key) return json({ error: 'Clave no válida' }, 400, cors)
                if (request.method === 'GET' || request.method === 'HEAD') return await handleGet(request, env, cors, key, url)
                if (request.method === 'PUT') return await handleUpload(request, env, cors, key)
                if (request.method === 'DELETE') return await handleDelete(request, env, cors, key)
            }

            return json({ error: 'No encontrado' }, 404, cors)
        } catch (error) {
            if (error instanceof HttpError) return json({ error: error.message }, error.status, cors)
            console.error(error)
            return json({ error: 'Error interno' }, 500, cors)
        }
    },
}

// ------------------------------------------------------------
// Handlers
// ------------------------------------------------------------

async function handleSign(request: Request, env: Env, cors: Headers): Promise<Response> {
    const userId = await authenticate(request, env)
    const body = (await request.json().catch(() => null)) as { keys?: unknown } | null
    const keys = Array.isArray(body?.keys) ? (body!.keys as unknown[]).filter((key): key is string => typeof key === 'string').slice(0, 300) : []

    const token = bearer(request)!
    const exp = stableExpiry()
    const origin = new URL(request.url).origin
    const urls: Record<string, string | null> = {}

    await Promise.all(
        keys.map(async (raw) => {
            const key = sanitizeKey(raw)
            if (!key || !(await canRead(key, userId, token, env))) {
                urls[raw] = null
                return
            }
            urls[raw] = `${origin}/f/${encodeKey(key)}?e=${exp}&s=${await sign(env, key, exp)}`
        })
    )

    return json({ urls, expiresAt: exp }, 200, cors)
}

async function handleGet(request: Request, env: Env, cors: Headers, key: string, url: URL): Promise<Response> {
    const exp = Number(url.searchParams.get('e'))
    const sig = url.searchParams.get('s') ?? ''
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) throw new HttpError(403, 'Enlace caducado')
    if (!(await verifySignature(env, key, exp, sig))) throw new HttpError(403, 'Firma no válida')

    const width = url.searchParams.get('w') ?? ''
    const wantsVariant = key.startsWith('covers/') && VARIANT_WIDTHS.includes(width)

    const find = async (name: string): Promise<R2ObjectLike | null> => {
        for (const candidate of keyCandidates(name)) {
            const found = await env.BUCKET.get(candidate, { range: request.headers, onlyIf: request.headers })
            if (found) return found
        }
        return null
    }

    let object = wantsVariant ? await find(`${key}.w${width}`) : null
    // Covers without a smaller copy (yet) are served in full.
    const fallback = wantsVariant && !object
    object ??= await find(key)
    if (!object) return json({ error: 'No encontrado' }, 404, cors)

    const headers = new Headers(cors)
    object.writeHttpMetadata(headers)
    headers.set('etag', object.httpEtag)
    headers.set('accept-ranges', 'bytes')
    headers.set('cache-control', `private, max-age=${fallback ? 300 : Math.max(60, exp - Math.floor(Date.now() / 1000))}`)

    // Conditional request satisfied (If-None-Match etc.): no body.
    if (!object.body) return new Response(null, { status: 304, headers })

    const range = object.range
    if (range && request.headers.has('range')) {
        const start = range.suffix != null ? object.size - range.suffix : range.offset ?? 0
        const length = range.suffix != null ? range.suffix : range.length ?? object.size - start
        headers.set('content-range', `bytes ${start}-${start + length - 1}/${object.size}`)
        headers.set('content-length', String(length))
        return new Response(request.method === 'HEAD' ? null : object.body, { status: 206, headers })
    }

    headers.set('content-length', String(object.size))
    return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers })
}

async function handleUpload(request: Request, env: Env, cors: Headers, key: string): Promise<Response> {
    const userId = await authenticate(request, env)
    if (!(await canWrite(key, userId, bearer(request)!, env))) throw new HttpError(403, 'No puedes subir archivos aquí')

    const maxBytes = Number(env.MAX_UPLOAD_MB ?? '60') * 1024 * 1024
    const length = Number(request.headers.get('content-length') ?? '0')
    if (length > maxBytes) throw new HttpError(413, 'El archivo es demasiado grande')

    await env.BUCKET.put(key, request.body, {
        httpMetadata: {
            contentType: request.headers.get('content-type') || 'application/octet-stream',
            cacheControl: 'private, max-age=31536000, immutable',
        },
    })
    return json({ key }, 200, cors)
}

async function handleDelete(request: Request, env: Env, cors: Headers, key: string): Promise<Response> {
    const userId = await authenticate(request, env)
    if (!ownsKey(key, userId) || !MEDIA_BUCKETS.has(key.split('/')[0])) throw new HttpError(403, 'Solo puedes borrar tus archivos')
    const names = key.startsWith('covers/') ? [key, ...VARIANT_WIDTHS.map((width) => `${key}.w${width}`)] : [key]
    await env.BUCKET.delete(names.flatMap(keyCandidates))
    return json({ key }, 200, cors)
}

/** Only approved members of the app (anyone can create an account, but it starts pending). */
async function requireApproved(userId: string, token: string, env: Env): Promise<void> {
    const profile = await getDocument(env, token, 'profiles', userId)
    if (!profile || profile.is_approved === false) throw new HttpError(403, 'Tu cuenta todavía no está aprobada')
}

async function handleUsage(request: Request, env: Env, cors: Headers): Promise<Response> {
    const userId = await authenticate(request, env)
    await requireApproved(userId, bearer(request)!, env)
    return json(await storageUsage(env), 200, cors)
}

async function handlePush(request: Request, env: Env, ctx: ExecutionContextLike, cors: Headers, pathname: string): Promise<Response> {
    const userId = await authenticate(request, env)
    const token = bearer(request)!
    const ready = !!env.VAPID_PUBLIC_KEY && !!env.VAPID_PRIVATE_KEY
    if (pathname === '/push/key' && request.method === 'GET') return json({ key: ready ? env.VAPID_PUBLIC_KEY : null }, 200, cors)

    const body = (await request.json().catch(() => null)) as { endpoint?: string } | null
    // Removing a device must work even without keys or approval (signing out).
    if (pathname === '/push/subscribe' && request.method === 'DELETE') {
        if (body?.endpoint) await removeSubscription(env, userId, body.endpoint)
        return json({ ok: true }, 200, cors)
    }

    if (!ready) throw new HttpError(503, 'Las notificaciones no están configuradas en el servidor')
    if (pathname === '/push/subscribe' && request.method === 'POST') {
        await requireApproved(userId, token, env)
        await saveSubscription(env, userId, body)
        return json({ ok: true }, 200, cors)
    }
    if (pathname === '/push/test' && request.method === 'POST') {
        return json({ delivered: await sendTest(env, userId) }, 200, cors)
    }
    if (pathname === '/push/notify' && request.method === 'POST') {
        return json(await notify(env, ctx, userId, token, body), 200, cors)
    }
    return json({ error: 'No encontrado' }, 404, cors)
}

// ------------------------------------------------------------
// Authorization
// ------------------------------------------------------------

/** Group-scoped buckets use `<groupId>/...` paths: only members may read them. */
async function canRead(key: string, userId: string, token: string, env: Env): Promise<boolean> {
    const [bucket, first] = key.split('/')
    if (!MEDIA_BUCKETS.has(bucket)) return false
    if (GROUP_BUCKETS.has(bucket) && first && GROUP_ID_RE.test(first)) {
        return isGroupMember(first, userId, token, env)
    }
    return true // avatars, report images: any signed-in user.
}

/** Uploads must live under the uploader's own folder (generateStoragePath puts the user id in the path). */
async function canWrite(key: string, userId: string, token: string, env: Env): Promise<boolean> {
    if (!ownsKey(key, userId)) return false
    return canRead(key, userId, token, env)
}

function ownsKey(key: string, userId: string): boolean {
    return key.split('/').includes(userId)
}

/**
 * Reads `group_members/{groupId}_{userId}` through the Firestore REST API with the
 * user's own token, so the security rules decide (404 = not a member).
 */
function isGroupMember(groupId: string, userId: string, token: string, env: Env): Promise<boolean> {
    const cacheKey = `${userId}:${groupId}`
    const cached = memberCache.get(cacheKey)
    if (cached && cached.until > Date.now()) return cached.ok

    // The promise is cached, not the answer: signing a whole library asks once, not once per file
    // (the free plan allows 50 outgoing requests per invocation).
    if (memberCache.size > 1000) memberCache.clear()
    const entry = { ok: Promise.resolve(false), until: Date.now() + 10 * 60_000 }
    entry.ok = getDocument(env, token, 'group_members', `${groupId}_${userId}`).then(
        (member) => {
            if (!member) entry.until = Date.now() + 60_000
            return !!member
        },
        (error) => {
            // A database hiccup is not "you are not a member": fail the request so the app retries.
            memberCache.delete(cacheKey)
            throw error
        }
    )
    memberCache.set(cacheKey, entry)
    return entry.ok
}

// ------------------------------------------------------------
// Firebase ID token verification
// ------------------------------------------------------------

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

async function authenticate(request: Request, env: Env): Promise<string> {
    const token = bearer(request)
    if (!token) throw new HttpError(401, 'Falta la sesión')

    const cached = tokenCache.get(token)
    if (cached && cached.until > Date.now()) return cached.userId

    const verified = await verifyFirebaseToken(token, env).catch(() => null)
    if (!verified) throw new HttpError(401, 'Sesión no válida')

    tokenCache.set(token, { userId: verified.sub, until: Math.min(verified.exp * 1000, Date.now() + 10 * 60_000) })
    if (tokenCache.size > 500) tokenCache.clear()
    return verified.sub
}

async function verifyFirebaseToken(token: string, env: Env): Promise<{ sub: string; exp: number } | null> {
    const [headerPart, payloadPart, signaturePart] = token.split('.')
    if (!headerPart || !payloadPart || !signaturePart) return null
    const header = JSON.parse(textFromBase64Url(headerPart)) as { alg?: string; kid?: string }
    const payload = JSON.parse(textFromBase64Url(payloadPart)) as { sub?: string; exp?: number; iat?: number; aud?: string; iss?: string }

    const now = Math.floor(Date.now() / 1000)
    if (header.alg !== 'RS256' || !header.kid) return null
    if (!payload.sub || !payload.exp || payload.exp < now || (payload.iat ?? 0) > now + 300) return null
    if (payload.aud !== env.FIREBASE_PROJECT_ID || payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`) return null

    const jwk = (await loadJwks()).find((candidate) => (candidate as { kid?: string }).kid === header.kid)
    if (!jwk) return null
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const valid = await crypto.subtle.verify(
        { name: 'RSASSA-PKCS1-v1_5' },
        key,
        bytesFromBase64Url(signaturePart),
        new TextEncoder().encode(`${headerPart}.${payloadPart}`)
    )
    return valid ? { sub: payload.sub, exp: payload.exp } : null
}

async function loadJwks(): Promise<JsonWebKey[]> {
    if (jwksCache && jwksCache.until > Date.now()) return jwksCache.keys
    const response = await fetch(GOOGLE_JWKS_URL)
    const keys = response.ok ? (((await response.json()) as { keys?: JsonWebKey[] }).keys ?? []) : []
    jwksCache = { keys, until: Date.now() + 60 * 60_000 }
    return keys
}

// ------------------------------------------------------------
// Signed URLs
// ------------------------------------------------------------

/** Expiry at the end of tomorrow (UTC): the URL stays identical all day, so browsers can cache files. */
function stableExpiry(): number {
    const now = Math.floor(Date.now() / 1000)
    return (Math.floor(now / DAY) + 2) * DAY
}

async function sign(env: Env, key: string, exp: number): Promise<string> {
    const hmacKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SIGNING_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const signature = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(`${key}\n${exp}`))
    return base64Url(new Uint8Array(signature))
}

async function verifySignature(env: Env, key: string, exp: number, provided: string): Promise<boolean> {
    const expected = await sign(env, key, exp)
    if (expected.length !== provided.length) return false
    let diff = 0
    for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i)
    return diff === 0
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

/** Some legacy rows store the path with the bucket name in front (e.g. "reports/reports/…"). */
function keyCandidates(key: string): string[] {
    const [bucket, second, ...rest] = key.split('/')
    if (second === bucket && rest.length > 0) return [key, [bucket, ...rest].join('/')]
    return [key, [bucket, bucket, second, ...rest].filter(Boolean).join('/')]
}

function sanitizeKey(raw: string): string | null {
    const key = raw.replace(/^\/+/, '')
    if (!key || key.length > 512 || key.includes('..') || key.includes('\\')) return null
    return key
}

function decodeKey(encoded: string): string | null {
    try {
        return sanitizeKey(encoded.split('/').map(decodeURIComponent).join('/'))
    } catch {
        return null
    }
}

function encodeKey(key: string): string {
    return key.split('/').map(encodeURIComponent).join('/')
}

function bearer(request: Request): string | null {
    const header = request.headers.get('authorization') ?? ''
    return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : null
}

function corsHeaders(request: Request, env: Env): Headers {
    const allowed = (env.ALLOWED_ORIGINS ?? '*').split(',').map((value) => value.trim())
    const origin = request.headers.get('origin') ?? ''
    const headers = new Headers({
        'access-control-allow-methods': 'GET, HEAD, PUT, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type, range',
        'access-control-expose-headers': 'content-range, content-length, accept-ranges, etag',
        'access-control-max-age': '86400',
        vary: 'origin',
    })
    headers.set('access-control-allow-origin', allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0] ?? '')
    return headers
}

function textFromBase64Url(value: string): string {
    return new TextDecoder().decode(bytesFromBase64Url(value))
}

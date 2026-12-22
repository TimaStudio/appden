// Web Push with WebCrypto only: message encryption (RFC 8291, aes128gcm) and VAPID (RFC 8292).
import { base64Url, bytesFromBase64Url, type Env } from './shared'

export interface PushSubscriptionData {
    endpoint: string
    keys: { p256dh: string; auth: string }
}

/** Only real push services: the Worker must never be turned into an open proxy. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]

export function isPushEndpoint(endpoint: string): boolean {
    try {
        const url = new URL(endpoint)
        return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname))
    } catch {
        return false
    }
}

const text = (value: string) => new TextEncoder().encode(value)

function concat(...parts: Uint8Array[]): Uint8Array {
    const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
    let offset = 0
    for (const part of parts) {
        result.set(part, offset)
        offset += part.length
    }
    return result
}

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
    const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

export async function encryptPayload(subscription: PushSubscriptionData, payload: string): Promise<Uint8Array> {
    const clientPublic = bytesFromBase64Url(subscription.keys.p256dh)
    const authSecret = bytesFromBase64Url(subscription.keys.auth)

    const server = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    const serverPublic = new Uint8Array((await crypto.subtle.exportKey('raw', server.publicKey)) as ArrayBuffer)
    const clientKey = await crypto.subtle.importKey('raw', clientPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clientKey } as never, server.privateKey, 256))

    const ikm = await hkdf(authSecret, shared, concat(text('WebPush: info\0'), clientPublic, serverPublic), 32)
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const contentKey = await hkdf(salt, ikm, text('Content-Encoding: aes128gcm\0'), 16)
    const nonce = await hkdf(salt, ikm, text('Content-Encoding: nonce\0'), 12)

    const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
    // 0x02 marks the last (and only) record.
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(text(payload), new Uint8Array([2]))))

    const recordSize = new Uint8Array(4)
    new DataView(recordSize.buffer).setUint32(0, 4096)
    return concat(salt, recordSize, new Uint8Array([serverPublic.length]), serverPublic, cipher)
}

async function vapidHeader(env: Env, endpoint: string): Promise<string> {
    const publicKey = bytesFromBase64Url(env.VAPID_PUBLIC_KEY!)
    const key = await crypto.subtle.importKey(
        'jwk',
        {
            kty: 'EC',
            crv: 'P-256',
            x: base64Url(publicKey.slice(1, 33)),
            y: base64Url(publicKey.slice(33, 65)),
            d: env.VAPID_PRIVATE_KEY!,
        },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
    )
    const header = base64Url(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
    const claims = base64Url(
        text(
            JSON.stringify({
                aud: new URL(endpoint).origin,
                exp: Math.floor(Date.now() / 1000) + 12 * 3600,
                sub: env.VAPID_SUBJECT || 'https://appdenski.tmst.es',
            })
        )
    )
    const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${header}.${claims}`)))
    return `vapid t=${header}.${claims}.${base64Url(signature)}, k=${env.VAPID_PUBLIC_KEY}`
}

/** Sends one encrypted message. Returns the push service's HTTP status. */
export async function sendPush(env: Env, subscription: PushSubscriptionData, payload: string): Promise<number> {
    const response = await fetch(subscription.endpoint, {
        method: 'POST',
        headers: {
            authorization: await vapidHeader(env, subscription.endpoint),
            'content-encoding': 'aes128gcm',
            'content-type': 'application/octet-stream',
            ttl: '86400',
            urgency: 'high',
        },
        body: await encryptPayload(subscription, payload),
    })
    return response.status
}

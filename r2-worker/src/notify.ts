// Push subscriptions and notifications.
//
// The client only says "I just created <kind> <id>". The Worker reads that document with
// the caller's token, checks they made it, and builds the recipients and the text itself,
// so nobody can send arbitrary messages to other people.
import { getDocument, queryArrayContains, type Doc } from './firestore'
import { HttpError, type Env, type ExecutionContextLike } from './shared'
import { isPushEndpoint, sendPush, type PushSubscriptionData } from './webpush'

export type NotifyKind = 'song' | 'post' | 'debt' | 'debt_paid' | 'playlist' | 'chronicle'

/** Private prefixes inside the bucket. `canRead` only allows the media buckets, so they are never served. */
const SUBSCRIPTIONS = '_push/'
const SENT = '_sent/'

const FRESH_MS = 15 * 60_000
/** Uploading an album must not ring everyone's phone once per track. */
const SONG_QUIET_MS = 5 * 60_000
/** Free plan: 50 external requests per invocation, shared with the Firestore reads. */
const MAX_PUSHES = 40

async function endpointHash(endpoint: string): Promise<string> {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))
    return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 32)
}

async function listKeys(env: Env, prefix: string): Promise<string[]> {
    const keys: string[] = []
    let cursor: string | undefined
    do {
        const page = await env.BUCKET.list({ prefix, cursor })
        keys.push(...page.objects.map((object) => object.key))
        cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
    return keys
}

export async function saveSubscription(env: Env, userId: string, body: unknown): Promise<void> {
    const data = body as Partial<PushSubscriptionData> | null
    if (!data?.endpoint || !data.keys?.p256dh || !data.keys.auth || data.endpoint.length > 1000) {
        throw new HttpError(400, 'Suscripción no válida')
    }
    if (!isPushEndpoint(data.endpoint)) throw new HttpError(400, 'Servicio de notificaciones no admitido')

    const hash = await endpointHash(data.endpoint)
    const own = `${SUBSCRIPTIONS}${userId}/${hash}.json`
    // A phone belongs to whoever is signed in on it now.
    const stale = (await listKeys(env, SUBSCRIPTIONS)).filter((key) => key !== own && key.endsWith(`/${hash}.json`))
    if (stale.length > 0) await env.BUCKET.delete(stale)
    await env.BUCKET.put(own, JSON.stringify({ endpoint: data.endpoint, keys: data.keys }), {
        httpMetadata: { contentType: 'application/json' },
    })
}

export async function removeSubscription(env: Env, userId: string, endpoint: string): Promise<void> {
    await env.BUCKET.delete(`${SUBSCRIPTIONS}${userId}/${await endpointHash(endpoint)}.json`)
}

type Message = { title: string; body: string; url: string; tag: string }

/** Delivers to every device of each recipient and forgets dead subscriptions. */
async function deliver(env: Env, recipients: string[], messageFor: (userId: string) => Message): Promise<number> {
    const targets: Array<{ userId: string; key: string }> = []
    for (const userId of recipients) {
        for (const key of await listKeys(env, `${SUBSCRIPTIONS}${userId}/`)) targets.push({ userId, key })
    }

    let delivered = 0
    await Promise.all(
        targets.slice(0, MAX_PUSHES).map(async ({ userId, key }) => {
            try {
                const stored = await env.BUCKET.get(key)
                if (!stored?.text) return
                const subscription = JSON.parse(await stored.text()) as PushSubscriptionData
                const status = await sendPush(env, subscription, JSON.stringify(messageFor(userId)))
                if (status === 404 || status === 410) await env.BUCKET.delete(key)
                else if (status >= 200 && status < 300) delivered += 1
                else console.warn('[push] rejected', status, new URL(subscription.endpoint).hostname)
            } catch (error) {
                console.warn('[push] failed', error)
            }
        })
    )
    return delivered
}

export async function sendTest(env: Env, userId: string): Promise<number> {
    return deliver(env, [userId], () => ({
        title: 'The Appden',
        body: 'Las notificaciones funcionan en este dispositivo.',
        url: '/notifications',
        tag: 'test',
    }))
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value)
const isFresh = (value: unknown) => Math.abs(Date.now() - new Date(str(value)).getTime()) < FRESH_MS

function money(amount: unknown, currency: unknown): string {
    const code = str(currency) || 'EUR'
    try {
        return new Intl.NumberFormat('es-ES', { style: 'currency', currency: code }).format(Number(amount))
    } catch {
        return `${Number(amount).toFixed(2)} ${code}`
    }
}

async function groupMembers(env: Env, token: string, groupId: unknown): Promise<string[]> {
    const group = await getDocument(env, token, 'groups', str(groupId))
    return list(group?.member_ids)
}

const COLLECTION: Record<NotifyKind, string> = { song: 'songs', post: 'posts', debt: 'debts', debt_paid: 'debts', playlist: 'playlists', chronicle: 'chronicles' }

/**
 * Validates the event and returns who to tell and what to say, or null when
 * the caller did not create it, it is old, or nobody should be told.
 */
async function describeEvent(
    env: Env,
    token: string,
    userId: string,
    name: string,
    kind: NotifyKind,
    item: Doc
): Promise<{ recipients: string[]; messageFor: (to: string) => Message } | null> {
    const tag = `${kind}-${item.id}`

    if (kind === 'song') {
        if (item.uploaded_by !== userId || !isFresh(item.created_at)) return null
        const message = { title: 'Nueva canción', body: `${name} ha subido «${clip(str(item.title), 80)}»`, url: `/music/${item.id}`, tag }
        return { recipients: await groupMembers(env, token, item.group_id), messageFor: () => message }
    }

    if (kind === 'playlist') {
        if (item.created_by !== userId || !isFresh(item.created_at)) return null
        const message = { title: 'Nueva playlist', body: `${name} ha creado «${clip(str(item.name), 80)}»`, url: `/playlists/${item.id}`, tag }
        return { recipients: await groupMembers(env, token, item.group_id), messageFor: () => message }
    }

    if (kind === 'chronicle') {
        if (item.created_by !== userId || !isFresh(item.created_at)) return null
        const message = { title: 'Nueva crónica', body: `${name} ha abierto «${clip(str(item.title), 80)}». Cuenta tu parte.`, url: `/cronicas/${item.id}`, tag }
        return { recipients: await groupMembers(env, token, item.group_id), messageFor: () => message }
    }

    if (kind === 'post') {
        if (item.user_id !== userId || !isFresh(item.created_at) || item.visibility === 'private') return null
        let recipients: string[]
        if (item.visibility === 'group') {
            recipients = await groupMembers(env, token, item.group_id)
        } else {
            // A public post reaches the author's groups and friends.
            const [groups, friendships] = await Promise.all([
                queryArrayContains(env, token, 'groups', 'member_ids', userId),
                queryArrayContains(env, token, 'friendships', 'participants', userId),
            ])
            recipients = [...groups.flatMap((group) => list(group.member_ids)), ...friendships.flatMap((row) => list(row.participants))]
        }
        const message = { title: `${name} ha publicado`, body: clip(str(item.content), 140), url: '/social', tag }
        return { recipients, messageFor: () => message }
    }

    const involved = [str(item.creditor_id), str(item.debtor_id)]
    const url = `/debts/${item.id}`
    const amount = money(item.amount, item.currency)
    const concept = clip(str(item.concept), 60)

    if (kind === 'debt') {
        if (item.created_by !== userId || !isFresh(item.created_at)) return null
        return {
            recipients: involved,
            messageFor: (to) => ({
                title: 'Nueva deuda',
                body:
                    to === item.debtor_id && userId === item.creditor_id
                        ? `${name} te ha apuntado ${amount} por «${concept}»`
                        : `${name} ha apuntado una deuda de ${amount} por «${concept}»`,
                url,
                tag,
            }),
        }
    }

    if (item.status !== 'paid' || !isFresh(item.updated_at) || ![...involved, str(item.created_by)].includes(userId)) return null
    const message = { title: 'Deuda saldada', body: `${name} ha saldado «${concept}» (${amount})`, url, tag }
    return { recipients: involved, messageFor: () => message }
}

export async function notify(
    env: Env,
    ctx: ExecutionContextLike,
    userId: string,
    token: string,
    body: unknown
): Promise<{ recipients: number }> {
    const { kind, id } = (body ?? {}) as { kind?: string; id?: string }
    if (!kind || !Object.prototype.hasOwnProperty.call(COLLECTION, kind) || !id || !/^[0-9A-Za-z_-]{1,80}$/.test(id)) {
        throw new HttpError(400, 'Aviso no válido')
    }
    const eventKind = kind as NotifyKind

    const [profile, item] = await Promise.all([
        getDocument(env, token, 'profiles', userId),
        getDocument(env, token, COLLECTION[eventKind], id),
    ])
    if (!profile || profile.is_approved === false || !item) throw new HttpError(403, 'No puedes enviar este aviso')

    // One push per event, even if the request is repeated.
    const marker = `${SENT}${eventKind}/${id}`
    if (await env.BUCKET.head(marker)) return { recipients: 0 }

    const name = str(profile.display_name).trim() || 'Alguien'
    const event = await describeEvent(env, token, userId, name, eventKind, item)
    if (!event) return { recipients: 0 }

    const recipients = Array.from(new Set(event.recipients)).filter((to) => to && to !== userId)
    if (recipients.length === 0) return { recipients: 0 }

    if (eventKind === 'song') {
        const quiet = `${SENT}song-actor/${userId}`
        const last = await env.BUCKET.head(quiet)
        if (last && Date.now() - last.uploaded.getTime() < SONG_QUIET_MS) return { recipients: 0 }
        await env.BUCKET.put(quiet, '')
    }
    await env.BUCKET.put(marker, '')

    ctx.waitUntil(deliver(env, recipients, event.messageFor))
    return { recipients: recipients.length }
}

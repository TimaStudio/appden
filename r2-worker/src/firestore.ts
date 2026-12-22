// Firestore REST reads made with the caller's own ID token, so the security rules decide.
import { HttpError, type Env } from './shared'

type RestValue = {
    stringValue?: string
    integerValue?: string
    doubleValue?: number
    booleanValue?: boolean
    timestampValue?: string
    nullValue?: null
    arrayValue?: { values?: RestValue[] }
    mapValue?: { fields?: Record<string, RestValue> }
}

export type Doc = { id: string; [field: string]: unknown }

function decode(value: RestValue): unknown {
    if (value.stringValue !== undefined) return value.stringValue
    if (value.integerValue !== undefined) return Number(value.integerValue)
    if (value.doubleValue !== undefined) return value.doubleValue
    if (value.booleanValue !== undefined) return value.booleanValue
    if (value.timestampValue !== undefined) return value.timestampValue
    if (value.arrayValue) return (value.arrayValue.values ?? []).map(decode)
    if (value.mapValue) return decodeFields(value.mapValue.fields)
    return null
}

function decodeFields(fields: Record<string, RestValue> | undefined): Record<string, unknown> {
    return Object.fromEntries(Object.entries(fields ?? {}).map(([key, value]) => [key, decode(value)]))
}

function toDoc(raw: { name: string; fields?: Record<string, RestValue> }): Doc {
    return { ...decodeFields(raw.fields), id: raw.name.split('/').pop()! }
}

export function documentsUrl(env: Env): string {
    return `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
}

/** A document, or null when it does not exist or the caller may not read it. */
export async function getDocument(env: Env, token: string, collection: string, id: string): Promise<Doc | null> {
    const response = await fetch(`${documentsUrl(env)}/${collection}/${encodeURIComponent(id)}`, {
        headers: { authorization: `Bearer ${token}` },
    })
    if (response.status === 403 || response.status === 404) return null
    if (!response.ok) throw new HttpError(503, 'La base de datos no responde. Inténtalo de nuevo.')
    return toDoc((await response.json()) as { name: string; fields?: Record<string, RestValue> })
}

/** Documents of a collection whose array field contains a value. */
export async function queryArrayContains(env: Env, token: string, collection: string, field: string, value: string): Promise<Doc[]> {
    const response = await fetch(`${documentsUrl(env)}:runQuery`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
            structuredQuery: {
                from: [{ collectionId: collection }],
                where: { fieldFilter: { field: { fieldPath: field }, op: 'ARRAY_CONTAINS', value: { stringValue: value } } },
            },
        }),
    })
    if (!response.ok) throw new HttpError(503, 'La base de datos no responde. Inténtalo de nuevo.')
    const rows = (await response.json()) as Array<{ document?: { name: string; fields?: Record<string, RestValue> } }>
    return rows.flatMap((row) => (row.document ? [toDoc(row.document)] : []))
}

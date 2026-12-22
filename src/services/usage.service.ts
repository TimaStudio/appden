import { collection, getCountFromServer, query, where } from 'firebase/firestore'
import { auth, db } from '@lib/firebase/client'
import { STORAGE_URL } from '@lib/storage/r2'

export interface StorageUsage {
    limitBytes: number
    totalBytes: number
    objects: number
    categories: Record<string, { bytes: number; objects: number }>
    measuredAt: string
}

/** Firestore free tier: 1 GiB of stored data. */
export const DATABASE_LIMIT_BYTES = 1024 ** 3
/** Average document plus its indexes. */
const BYTES_PER_DOCUMENT = 2_000
const GROUP_COLLECTIONS = ['songs', 'playlists', 'playlist_songs', 'albums', 'debts', 'group_activity', 'song_comments', 'files']
const OWN_COLLECTIONS = ['notifications', 'favorites']

export const usageService = {
    /** Real size of every file in the bucket, measured by the Worker. */
    async getFiles(): Promise<StorageUsage> {
        const token = await auth.currentUser?.getIdToken()
        if (!token) throw new Error('Necesitas iniciar sesión.')
        const response = await fetch(`${STORAGE_URL}/usage`, { headers: { authorization: `Bearer ${token}` } })
        const data = (await response.json().catch(() => null)) as (StorageUsage & { error?: string }) | null
        if (!response.ok || !data?.categories) throw new Error(data?.error ?? 'No se pudo medir el almacenamiento.')
        return data
    },

    /**
     * The database does not tell apps its size: estimated from the documents this user
     * can count (their groups, their notifications times the number of members).
     */
    async estimateDatabase(userId: string, groups: Array<{ id: string; member_ids?: string[] }>): Promise<{ documents: number; bytes: number }> {
        const count = async (name: string, field: string, value: string) =>
            (await getCountFromServer(query(collection(db, name), where(field, '==', value)))).data().count
        const members = Math.max(1, new Set(groups.flatMap((group) => group.member_ids ?? [])).size)

        const [shared, own] = await Promise.all([
            Promise.all(groups.flatMap((group) => GROUP_COLLECTIONS.map((name) => count(name, 'group_id', group.id)))),
            Promise.all(OWN_COLLECTIONS.map((name) => count(name, 'user_id', userId))),
        ])
        const documents = shared.reduce((total, value) => total + value, 0) + own.reduce((total, value) => total + value, 0) * members
        return { documents, bytes: documents * BYTES_PER_DOCUMENT }
    },
}

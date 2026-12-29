// ============================================================
// Crónicas: shared stories of a trip, a dinner or whatever the group wants to remember.
//
// Quota: the list is one query (counters and authors live in the chronicle itself) and a
// story is one document plus its entries. Photos go to the covers bucket, so they get the
// small copies and the device cache that artwork already has.
// ============================================================
import { arrayUnion, collection, doc, increment, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { STORAGE_BUCKETS, db, getStorageUrl, storage } from '@lib/firebase/client'
import { displayNameOf, fetchProfilesMap, getById, newId, nowIso, queryDocs, sendNotifications } from '@lib/firebase/db'
import { compressImage } from '@lib/images'
import { generateStoragePath } from '@lib/utils'
import { pushService } from '@services/push.service'
import type { Chronicle, ChronicleEntry, ChronicleKind, ChroniclePhoto } from '@features/chronicles/types'
import type { Group } from '@/types'

export interface ChronicleInput {
    title: string
    kind: ChronicleKind
    place: string | null
    startsOn: string
    endsOn: string | null
}

export interface EntryInput {
    day: string
    text: string
    songId: string | null
    /** Already stored photos that stay. */
    keep: ChroniclePhoto[]
    files: File[]
}

const PHOTO_SIDE = 1600

const signed = (path: string | null | undefined) => (path ? getStorageUrl(STORAGE_BUCKETS.COVERS, path).catch(() => null) : Promise.resolve(null))

async function sizeOf(file: File): Promise<{ w: number; h: number }> {
    try {
        const bitmap = await createImageBitmap(file)
        const size = { w: bitmap.width, h: bitmap.height }
        bitmap.close()
        return size
    } catch {
        return { w: 4, h: 3 }
    }
}

async function uploadPhoto(groupId: string, userId: string, file: File): Promise<ChroniclePhoto> {
    const photo = await compressImage(file, PHOTO_SIDE, 0.8)
    const size = await sizeOf(photo)
    const path = generateStoragePath(`${groupId}/cronicas`, userId, photo.name)
    const { error } = await storage.from(STORAGE_BUCKETS.COVERS).upload(path, photo, { contentType: photo.type || undefined })
    if (error) throw new Error('No se pudo subir una de las fotos. Comprueba la conexión e inténtalo de nuevo.')
    // Small copies are best effort: without them the full photo is served.
    await Promise.all(
        [160, 480].map(async (width) => {
            const small = await compressImage(photo, width, 0.78)
            if (small !== photo) await storage.from(STORAGE_BUCKETS.COVERS).upload(`${path}.w${width}`, small, { contentType: small.type })
        })
    ).catch(() => undefined)
    return { path, ...size }
}

/** One after another: a phone sending eight photos at once runs out of memory. */
async function uploadPhotos(groupId: string, userId: string, files: File[], onProgress?: (done: number) => void): Promise<ChroniclePhoto[]> {
    const photos: ChroniclePhoto[] = []
    try {
        for (const file of files) {
            photos.push(await uploadPhoto(groupId, userId, file))
            onProgress?.(photos.length)
        }
    } catch (error) {
        await removePhotos(photos)
        throw error
    }
    return photos
}

async function removePhotos(photos: ChroniclePhoto[]): Promise<void> {
    if (photos.length === 0) return
    await storage
        .from(STORAGE_BUCKETS.COVERS)
        .remove(photos.map((photo) => photo.path))
        .catch(() => undefined)
}

async function withAuthors(chronicles: Chronicle[]): Promise<Chronicle[]> {
    const profiles = await fetchProfilesMap(chronicles.flatMap((item) => [item.created_by, ...item.author_ids]))
    return Promise.all(
        chronicles.map(async (item) => ({
            ...item,
            authors: Array.from(new Set([item.created_by, ...item.author_ids])).flatMap((id) => profiles.get(id) ?? []),
            cover_url: await signed(item.cover_path),
        }))
    )
}

export const chroniclesService = {
    /** Newest story first (by the date it happened). */
    async list(groupId: string): Promise<Chronicle[]> {
        const rows = await queryDocs<Chronicle>('chronicles', where('group_id', '==', groupId))
        return withAuthors(rows.sort((a, b) => b.starts_on.localeCompare(a.starts_on) || b.created_at.localeCompare(a.created_at)))
    },

    async get(id: string): Promise<{ chronicle: Chronicle; entries: ChronicleEntry[] }> {
        const row = await getById<Chronicle>('chronicles', id)
        if (!row) throw new Error('Esta crónica ya no existe.')
        const [[chronicle], rows] = await Promise.all([
            withAuthors([row]),
            queryDocs<ChronicleEntry>('chronicle_entries', where('group_id', '==', row.group_id), where('chronicle_id', '==', id)),
        ])
        const profiles = await fetchProfilesMap(rows.map((entry) => entry.user_id))
        const entries = await Promise.all(
            rows
                .sort((a, b) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at))
                .map(async (entry) => ({
                    ...entry,
                    author: profiles.get(entry.user_id),
                    photo_urls: await Promise.all(entry.photos.map((photo) => signed(photo.path))),
                }))
        )
        return { chronicle, entries }
    },

    async create(groupId: string, userId: string, input: ChronicleInput): Promise<string> {
        const id = newId()
        const now = nowIso()
        const title = input.title.trim()
        await setDoc(doc(db, 'chronicles', id), {
            group_id: groupId,
            title,
            kind: input.kind,
            place: input.place?.trim() || null,
            starts_on: input.startsOn,
            ends_on: input.endsOn && input.endsOn > input.startsOn ? input.endsOn : null,
            cover_path: null,
            song_ids: [],
            created_by: userId,
            author_ids: [],
            entry_count: 0,
            created_at: now,
            updated_at: now,
        })
        // Saved: failing to tell the others must not look like a failed save.
        void announce(groupId, userId, id, (name) => `${name} ha abierto la crónica "${title}". Cuenta tu parte.`)
        pushService.notify('chronicle', id)
        return id
    },

    async update(id: string, input: ChronicleInput): Promise<void> {
        await updateDoc(doc(db, 'chronicles', id), {
            title: input.title.trim(),
            kind: input.kind,
            place: input.place?.trim() || null,
            starts_on: input.startsOn,
            ends_on: input.endsOn && input.endsOn > input.startsOn ? input.endsOn : null,
            updated_at: nowIso(),
        })
    },

    async setSongs(id: string, songIds: string[]): Promise<void> {
        await updateDoc(doc(db, 'chronicles', id), { song_ids: songIds, updated_at: nowIso() })
    },

    async setCover(id: string, path: string): Promise<void> {
        await updateDoc(doc(db, 'chronicles', id), { cover_path: path, updated_at: nowIso() })
    },

    async addEntry(chronicle: Chronicle, userId: string, input: EntryInput, onProgress?: (done: number) => void): Promise<void> {
        const photos = await uploadPhotos(chronicle.group_id, userId, input.files, onProgress)
        const now = nowIso()
        const batch = writeBatch(db)
        batch.set(doc(collection(db, 'chronicle_entries')), {
            chronicle_id: chronicle.id,
            group_id: chronicle.group_id,
            user_id: userId,
            day: input.day,
            text: input.text.trim(),
            photos,
            song_id: input.songId,
            created_at: now,
            updated_at: now,
        })
        batch.update(doc(db, 'chronicles', chronicle.id), {
            entry_count: increment(1),
            author_ids: arrayUnion(userId),
            ...(chronicle.cover_path || !photos[0] ? {} : { cover_path: photos[0].path }),
            updated_at: now,
        })
        try {
            await batch.commit()
        } catch (error) {
            await removePhotos(photos)
            throw error
        }
        void announce(chronicle.group_id, userId, chronicle.id, (name) => `${name} ha escrito en "${chronicle.title}"`)
    },

    async updateEntry(entry: ChronicleEntry, input: EntryInput, onProgress?: (done: number) => void): Promise<void> {
        const added = await uploadPhotos(entry.group_id, entry.user_id, input.files, onProgress)
        try {
            await updateDoc(doc(db, 'chronicle_entries', entry.id), {
                day: input.day,
                text: input.text.trim(),
                song_id: input.songId,
                photos: [...input.keep, ...added],
                updated_at: nowIso(),
            })
        } catch (error) {
            await removePhotos(added)
            throw error
        }
        const kept = new Set(input.keep.map((photo) => photo.path))
        await this.forgetPhotos(entry, entry.photos.filter((photo) => !kept.has(photo.path)))
    },

    async deleteEntry(entry: ChronicleEntry): Promise<void> {
        const batch = writeBatch(db)
        batch.delete(doc(db, 'chronicle_entries', entry.id))
        batch.update(doc(db, 'chronicles', entry.chronicle_id), { entry_count: increment(-1), updated_at: nowIso() })
        await batch.commit()
        await this.forgetPhotos(entry, entry.photos)
    },

    /** Deletes photos from storage, and the cover of the story if it was one of them. */
    async forgetPhotos(entry: ChronicleEntry, photos: ChroniclePhoto[]): Promise<void> {
        if (photos.length === 0) return
        const chronicle = await getById<Chronicle>('chronicles', entry.chronicle_id)
        if (chronicle?.cover_path && photos.some((photo) => photo.path === chronicle.cover_path)) {
            const rows = await queryDocs<ChronicleEntry>(
                'chronicle_entries',
                where('group_id', '==', entry.group_id),
                where('chronicle_id', '==', entry.chronicle_id)
            )
            const next = rows.flatMap((row) => row.photos).find((photo) => !photos.some((gone) => gone.path === photo.path))
            await updateDoc(doc(db, 'chronicles', entry.chronicle_id), { cover_path: next?.path ?? null, updated_at: nowIso() })
        }
        await removePhotos(photos)
    },

    /** Only whoever opened it (or runs the group). Everybody's entries go with it. */
    async remove(chronicle: Chronicle, entries: ChronicleEntry[]): Promise<void> {
        const batch = writeBatch(db)
        for (const entry of entries) batch.delete(doc(db, 'chronicle_entries', entry.id))
        batch.delete(doc(db, 'chronicles', chronicle.id))
        await batch.commit()
        // The Worker only lets each person delete their own files.
        await removePhotos(entries.flatMap((entry) => entry.photos))
    },
}

async function announce(groupId: string, actorId: string, id: string, body: (name: string) => string): Promise<void> {
    try {
        const [group, profiles] = await Promise.all([getById<Group>('groups', groupId), fetchProfilesMap([actorId])])
        await sendNotifications(
            actorId,
            (group?.member_ids ?? []).map((memberId) => ({
                user_id: memberId,
                group_id: groupId,
                type: 'chronicle' as const,
                title: 'Crónicas',
                body: body(displayNameOf(profiles.get(actorId))),
                resource_type: 'chronicle' as const,
                resource_id: id,
            }))
        )
    } catch (error) {
        console.warn('[Chronicles] No se pudo avisar al grupo:', error)
    }
}

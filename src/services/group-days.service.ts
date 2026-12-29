// ============================================================
// Daily drop, reactions and roulette results.
//
// Quota rules this file enforces:
//  - today is ONE document read, whatever the size of the group;
//  - past days never change, so each one is downloaded once per device;
//  - every action is one small write under the author's own key.
// If the server rejects READING the collection (rules not deployed yet), everything keeps
// working on this device and today's drop is uploaded as soon as it is accepted. A rejected
// write is a normal error: it must not hide what the rest of the group has shared.
// ============================================================
import { FirebaseError } from 'firebase/app'
import { arrayUnion, deleteField, doc, documentId, setDoc, where } from 'firebase/firestore'
import { db } from '@lib/firebase/client'
import { getById, nowIso, queryDocs } from '@lib/firebase/db'
import { DEMO, deviceStorage, storageNamespace } from '@lib/demo/flag'
import { dayKey, msUntilMidnight, shiftDay } from '@features/group-life/day'
import type { DailyDrop, DaySource, GameResult, GroupDay, ReactionKind, RouletteSpin } from '@features/group-life/types'

export const NOTE_MAX = 60
export const TITLE_MAX = 120
export const HISTORY_DAYS = 31
/** Same limit as the security rules. */
export const MAX_SPINS_PER_DAY = 40
/** The rules still accept late writes to yesterday for a couple of hours after midnight. */
const LATE_WRITES_MS = 2 * 60 * 60 * 1000

const COLLECTION = 'group_days'

interface DeviceDays {
    /** Every day before this one is already on the device. */
    syncedUntil: string | null
    days: Record<string, GroupDay>
    /** Day written only here because the server rejected it. */
    pendingDay: string | null
    /** Who wrote it: another account on the same device must not upload or drop it. */
    pendingBy?: string | null
}

/** Groups whose collection was rejected in this session: do not ask again until the app reloads. */
const rejected = new Set<string>()

const storageKey = (groupId: string) => `${storageNamespace}:days:${groupId}`

function normalize(raw: Partial<GroupDay> | null | undefined, groupId: string, day: string): GroupDay {
    return { group_id: groupId, day, drops: raw?.drops ?? {}, reactions: raw?.reactions ?? {}, spins: raw?.spins ?? {}, games: raw?.games ?? {} }
}

function readDevice(groupId: string): DeviceDays {
    try {
        const raw = deviceStorage().getItem(storageKey(groupId))
        if (raw) return JSON.parse(raw) as DeviceDays
    } catch {
        // Unreadable copy: start over.
    }
    return { syncedUntil: null, days: {}, pendingDay: null }
}

function writeDevice(groupId: string, state: DeviceDays): void {
    const oldest = shiftDay(dayKey(), -HISTORY_DAYS - 1)
    const days = Object.fromEntries(Object.entries(state.days).filter(([day]) => day >= oldest))
    try {
        deviceStorage().setItem(storageKey(groupId), JSON.stringify({ ...state, days }))
    } catch {
        // Storage full or blocked: only the cache is lost.
    }
}

const isRejection = (error: unknown) => error instanceof FirebaseError && error.code === 'permission-denied'
const isLocal = (groupId: string) => DEMO || rejected.has(groupId)

/** Reads from the server, or from the device when the server does not take the collection. */
async function readWithFallback<T>(groupId: string, cloud: () => Promise<T>, local: () => T): Promise<T> {
    if (isLocal(groupId)) return local()
    try {
        return await cloud()
    } catch (error) {
        if (!isRejection(error)) throw error
        rejected.add(groupId)
        console.warn('[GroupDays] El servidor no acepta group_days todavía; se guarda en este dispositivo.')
        return local()
    }
}

/** Where a write goes. Reads always come first, so by now it is known whether the server takes it. */
async function write(groupId: string, cloud: () => Promise<void>, local: () => void): Promise<void> {
    if (isLocal(groupId)) local()
    else await cloud()
}

function changeOnDevice(groupId: string, day: string, userId: string, change: (draft: GroupDay) => GroupDay): void {
    const state = readDevice(groupId)
    state.days[day] = change(normalize(state.days[day], groupId, day))
    state.pendingDay = day
    state.pendingBy = userId
    writeDevice(groupId, state)
}

const merge = (groupId: string, day: string, data: Record<string, unknown>) =>
    setDoc(doc(db, COLLECTION, `${groupId}_${day}`), { group_id: groupId, day, updated_at: nowIso(), ...data }, { merge: true })

/** Uploads what was written while the server was rejecting the collection. */
async function uploadPending(groupId: string, day: string, userId: string, remote: GroupDay): Promise<GroupDay> {
    const state = readDevice(groupId)
    if (!state.pendingDay || (state.pendingDay === day && state.pendingBy !== userId)) return remote

    const drop = state.pendingDay === day ? state.days[day]?.drops[userId] : undefined
    let result = remote
    if (drop && !remote.drops[userId]) {
        try {
            await merge(groupId, day, { drops: { [userId]: drop } })
        } catch (error) {
            // Still pending: it will be tried again the next time the day is read.
            console.warn('[GroupDays] No se pudo subir el tema pendiente:', error)
            return remote
        }
        result = { ...remote, drops: { ...remote.drops, [userId]: drop } }
    }
    writeDevice(groupId, { ...readDevice(groupId), pendingDay: null, pendingBy: null })
    return result
}

export const groupDaysService = {
    async getDay(groupId: string, day: string, userId: string): Promise<{ day: GroupDay; source: DaySource }> {
        const data = await readWithFallback(
            groupId,
            async () => {
                const remote = normalize(await getById<GroupDay>(COLLECTION, `${groupId}_${day}`), groupId, day)
                return uploadPending(groupId, day, userId, remote)
            },
            () => normalize(readDevice(groupId).days[day], groupId, day)
        )
        return { day: data, source: isLocal(groupId) && !DEMO ? 'local' : 'cloud' }
    },

    /** Closed days (yesterday and back), newest first. Only asks for the ones this device is missing. */
    async getHistory(groupId: string, today: string): Promise<GroupDay[]> {
        const oldest = shiftDay(today, -HISTORY_DAYS)
        const collect = () =>
            Object.values(readDevice(groupId).days)
                .filter((item) => item.day < today && item.day >= oldest)
                .sort((a, b) => b.day.localeCompare(a.day))

        const synced = readDevice(groupId).syncedUntil
        if (synced && synced >= today) return collect()

        return readWithFallback(
            groupId,
            async () => {
                const from = synced && synced > oldest ? synced : oldest
                // Equality plus a document id range is covered by the automatic indexes.
                const rows = await queryDocs<GroupDay>(
                    COLLECTION,
                    where('group_id', '==', groupId),
                    where(documentId(), '>=', `${groupId}_${from}`),
                    where(documentId(), '<', `${groupId}_${today}`)
                )
                const yesterdayIsClosed = msUntilMidnight() < 24 * 60 * 60 * 1000 - LATE_WRITES_MS
                const state = readDevice(groupId)
                for (const row of rows) state.days[row.day] = normalize(row, groupId, row.day)
                writeDevice(groupId, { ...state, syncedUntil: yesterdayIsClosed ? today : shiftDay(today, -1) })
                return collect()
            },
            collect
        )
    },

    async saveDrop(groupId: string, day: string, userId: string, drop: DailyDrop): Promise<void> {
        await write(
            groupId,
            () => merge(groupId, day, { drops: { [userId]: drop } }),
            () => changeOnDevice(groupId, day, userId, (draft) => ({ ...draft, drops: { ...draft.drops, [userId]: drop } }))
        )
    },

    /** One reaction per person and drop; `null` takes it back. */
    async react(groupId: string, day: string, userId: string, targetId: string, reaction: ReactionKind | null): Promise<void> {
        await write(
            groupId,
            () => merge(groupId, day, { reactions: { [userId]: { [targetId]: reaction ?? deleteField() } } }),
            () => changeOnDevice(groupId, day, userId, (draft) => applyReaction(draft, userId, targetId, reaction))
        )
    },

    /** Written once: the rules reject a second result for the same day. */
    async saveGame(groupId: string, day: string, userId: string, result: GameResult): Promise<void> {
        await write(
            groupId,
            () => merge(groupId, day, { games: { [userId]: result } }),
            () => changeOnDevice(groupId, day, userId, (draft) => ({ ...draft, games: { ...draft.games, [userId]: result } }))
        )
    },

    async recordSpin(groupId: string, day: string, userId: string, spin: RouletteSpin): Promise<void> {
        await write(
            groupId,
            () => merge(groupId, day, { spins: { [userId]: arrayUnion(spin) } }),
            () => changeOnDevice(groupId, day, userId, (draft) => applySpin(draft, userId, spin))
        )
    },
}

export function applyReaction(day: GroupDay, userId: string, targetId: string, reaction: ReactionKind | null): GroupDay {
    const mine = { ...(day.reactions[userId] ?? {}) }
    if (reaction) mine[targetId] = reaction
    else delete mine[targetId]
    return { ...day, reactions: { ...day.reactions, [userId]: mine } }
}

export function applySpin(day: GroupDay, userId: string, spin: RouletteSpin): GroupDay {
    return { ...day, spins: { ...day.spins, [userId]: [...(day.spins[userId] ?? []), spin] } }
}

/** Replaces the device copy (demo mode): a reload starts the whole story again, like the debts. */
export function seedGroupDays(groupId: string, days: GroupDay[]): void {
    writeDevice(groupId, { syncedUntil: null, pendingDay: null, days: Object.fromEntries(days.map((day) => [day.day, day])) })
}

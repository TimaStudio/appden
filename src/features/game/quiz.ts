// ============================================================
// "¿Cuál es?": five fragments of the group's own songs, the same for everybody that day.
// No server involved: the day and the song list decide the questions on every phone.
// ============================================================
import { dayKey } from '@features/group-life/day'
import type { GroupDay } from '@features/group-life/types'
import type { Song } from '@/types'

export const ROUNDS = 5
export const MIN_SONGS = 5
/** Seconds you can hear and the points left if you answer then. */
export const STAGES = [
    { seconds: 2, points: 100 },
    { seconds: 5, points: 70 },
    { seconds: 10, points: 40 },
] as const
export const MAX_SCORE = ROUNDS * STAGES[0].points

export interface Round {
    song: Song
    /** Four songs, one of them the answer. */
    options: Song[]
    /** Where the fragment starts, as a fraction of the song. */
    start: number
}

function seeded(text: string): () => number {
    let state = 2166136261
    for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619)
    return () => {
        state = (state + 0x6d2b79f5) | 0
        let value = Math.imul(state ^ (state >>> 15), 1 | state)
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    }
}

function shuffled<T>(items: T[], random: () => number): T[] {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
}

const plain = (title: string) => title.trim().toLocaleLowerCase('es')

/** Songs that can come up today. Today's uploads wait until tomorrow so the questions never change during the day. */
export function playableSongs(songs: Song[], day: string): Song[] {
    const titles = new Set<string>()
    return songs
        .filter((song) => song.audio_url && dayKey(new Date(song.created_at)) < day)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        .filter((song) => {
            const title = plain(song.title)
            if (titles.has(title)) return false
            titles.add(title)
            return true
        })
}

export function buildRounds(songs: Song[], groupId: string, day: string): Round[] {
    const pool = playableSongs(songs, day)
    if (pool.length < MIN_SONGS) return []
    const random = seeded(`${groupId}:${day}`)
    return shuffled(pool, random)
        .slice(0, ROUNDS)
        .map((song) => {
            const others = shuffled(
                pool.filter((candidate) => candidate.id !== song.id),
                random
            ).slice(0, 3)
            return { song, options: shuffled([song, ...others], random), start: 0.15 + random() * 0.5 }
        })
}

export interface Standing {
    userId: string
    score: number
    games: number
}

/** Adds up the results of several days, best first. */
export function standings(days: Array<GroupDay | undefined>): Standing[] {
    const totals = new Map<string, Standing>()
    for (const day of days) {
        for (const [userId, result] of Object.entries(day?.games ?? {})) {
            const row = totals.get(userId) ?? { userId, score: 0, games: 0 }
            totals.set(userId, { userId, score: row.score + result.score, games: row.games + 1 })
        }
    }
    return Array.from(totals.values()).sort((a, b) => b.score - a.score || a.games - b.games)
}

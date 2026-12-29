import type { DebtCurrency } from '@/types'

export type ReactionKind = 'crown' | 'fire' | 'skull'

export interface DailyDrop {
    title: string
    artist: string | null
    /** http(s) link to the song elsewhere. */
    link: string | null
    /** Up to NOTE_MAX characters. */
    note: string | null
    /** Set when the song is in the group's library, so it can be played here. */
    song_id: string | null
    at: string
}

/** `stake`: loser owes the winner. `double`: an open debt is doubled or wiped. `round`: loser pays, nothing is written down. */
export type SpinMode = 'stake' | 'double' | 'round'

export interface RouletteSpin {
    id: string
    at: string
    mode: SpinMode
    players: string[]
    loser: string
    /** Null in `round`, where nobody in particular wins. */
    winner: string | null
    cents: number
    currency: DebtCurrency
}

/** One go a day at guessing the group's songs. `marks` has the points of each round. */
export interface GameResult {
    score: number
    marks: number[]
    at: string
}

/**
 * `group_days/{groupId}_{YYYY-MM-DD}`: everything social that happened in a group in one day.
 * One document, so opening the app costs a single read. Each person only writes under their own uid.
 */
export interface GroupDay {
    group_id: string
    day: string
    drops: Record<string, DailyDrop>
    /** voter uid -> drop owner uid -> reaction */
    reactions: Record<string, Record<string, ReactionKind>>
    spins: Record<string, RouletteSpin[]>
    /** Missing in days saved before the game existed. */
    games?: Record<string, GameResult>
}

/** `local`: the server does not accept `group_days` yet, so it only lives on this device. */
export type DaySource = 'cloud' | 'local'

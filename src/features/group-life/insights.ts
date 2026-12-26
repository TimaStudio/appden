// ============================================================
// Everything the social layer shows, computed from data already on the device
// (the debt list and the day documents). No reads happen here.
// ============================================================
import { remainingCents } from '@features/debts/balances'
import { amountToCents } from '@features/debts/split'
import { mainCurrency } from '@services/debts.service'
import type { DailyDrop, GroupDay, ReactionKind, RouletteSpin } from '@features/group-life/types'
import type { Debt, DebtCurrency, Profile } from '@/types'

export const REACTIONS: Array<{ kind: ReactionKind; emoji: string; label: string; points: number }> = [
    { kind: 'crown', emoji: '👑', label: 'Temazo', points: 3 },
    { kind: 'fire', emoji: '🔥', label: 'Fuego', points: 2 },
    { kind: 'skull', emoji: '💀', label: 'Me ha matado', points: 1 },
]

const POINTS = Object.fromEntries(REACTIONS.map(({ kind, points }) => [kind, points])) as Record<ReactionKind, number>

export interface RankedDrop {
    userId: string
    drop: DailyDrop
    points: number
    counts: Record<ReactionKind, number>
}

/** Drops of a day, most voted first (ties go to whoever dropped earlier). Votes for yourself do not count. */
export function rankDrops(day: GroupDay): RankedDrop[] {
    return Object.entries(day.drops)
        .map(([userId, drop]) => {
            const counts: Record<ReactionKind, number> = { crown: 0, fire: 0, skull: 0 }
            for (const [voter, votes] of Object.entries(day.reactions)) {
                const kind = votes[userId]
                if (kind && voter !== userId && kind in counts) counts[kind] += 1
            }
            const points = REACTIONS.reduce((sum, { kind }) => sum + counts[kind] * POINTS[kind], 0)
            return { userId, drop, points, counts }
        })
        .sort((a, b) => b.points - a.points || a.drop.at.localeCompare(b.drop.at))
}

/** The song of the day, or null while nobody has voted. */
export function songOfTheDay(day: GroupDay): RankedDrop | null {
    const [first] = rankDrops(day)
    return first && first.points > 0 ? first : null
}

/** Consecutive days with a drop, counting back from today (or from yesterday if today is still open). */
export function dropStreak(userId: string, today: GroupDay | undefined, history: GroupDay[], previousDay: (day: string) => string): number {
    const dropped = new Set(history.filter((item) => item.drops[userId]).map((item) => item.day))
    if (!today) return 0
    let streak = today.drops[userId] ? 1 : 0
    for (let day = previousDay(today.day); dropped.has(day); day = previousDay(day)) streak += 1
    return streak
}

// ------------------------------------------------------------ tribunal

export interface TribunalSeat {
    userId: string
    profile: Profile | undefined
    /** Always positive. */
    cents: number
}

export interface Tribunal {
    currency: DebtCurrency
    /** Whoever is owed the most, net. */
    bank: TribunalSeat | null
    /** Whoever owes the most, net. */
    defaulter: TribunalSeat | null
    circulatingCents: number
}

/** Net position per person in the group's main currency. The same person can never hold both titles. */
export function computeTribunal(debts: Debt[]): Tribunal {
    const open = debts.filter((debt) => remainingCents(debt) > 0)
    const currency = mainCurrency(open)
    const net = new Map<string, number>()
    const people = new Map<string, Profile>()
    let circulatingCents = 0

    for (const debt of open) {
        if (debt.creditor) people.set(debt.creditor_id, debt.creditor)
        if (debt.debtor) people.set(debt.debtor_id, debt.debtor)
        if (debt.currency !== currency) continue
        const cents = remainingCents(debt)
        circulatingCents += cents
        net.set(debt.creditor_id, (net.get(debt.creditor_id) ?? 0) + cents)
        net.set(debt.debtor_id, (net.get(debt.debtor_id) ?? 0) - cents)
    }

    const seats = Array.from(net.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    const seat = (entry: [string, number] | undefined, positive: boolean): TribunalSeat | null =>
        entry && (positive ? entry[1] > 0 : entry[1] < 0) ? { userId: entry[0], profile: people.get(entry[0]), cents: Math.abs(entry[1]) } : null

    return { currency, circulatingCents, bank: seat(seats[0], true), defaulter: seat(seats[seats.length - 1], false) }
}

export type TribunalTitle = 'bank' | 'defaulter'

export function titleOf(tribunal: Tribunal | null, userId: string | null | undefined): TribunalTitle | null {
    if (!tribunal || !userId) return null
    if (tribunal.bank?.userId === userId) return 'bank'
    return tribunal.defaulter?.userId === userId ? 'defaulter' : null
}

// ------------------------------------------------------------ moments

export type Moment =
    | { kind: 'settled'; id: string; at: string; debt: Debt }
    | { kind: 'song'; id: string; at: string; winner: RankedDrop }
    | { kind: 'spin'; id: string; at: string; spin: RouletteSpin }

/** Latest things worth telling: settled debts, songs of the day (closed days only) and roulette results. */
export function buildMoments(debts: Debt[], today: GroupDay | undefined, history: GroupDay[], limit = 12): Moment[] {
    const moments: Moment[] = debts
        .filter((debt) => debt.status === 'paid')
        .map((debt) => ({ kind: 'settled', id: `debt:${debt.id}`, at: debt.updated_at, debt }))

    for (const day of history) {
        const winner = songOfTheDay(day)
        if (winner) moments.push({ kind: 'song', id: `song:${day.day}`, at: `${day.day}T22:59:59.000Z`, winner })
    }
    for (const day of today ? [today, ...history] : history) {
        for (const spin of Object.values(day.spins).flat()) moments.push({ kind: 'spin', id: `spin:${spin.id}`, at: spin.at, spin })
    }
    return moments.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
}

// ------------------------------------------------------------ monthly ticket

export interface MonthlyTicket {
    /** YYYY-MM */
    month: string
    tribunal: Tribunal
    /** Whoever lent the most this month (debts written down this month). */
    patron: TribunalSeat | null
    /** Most voted song of the month. */
    anthem: { title: string; artist: string | null; droppedBy: string; points: number } | null
    dropCount: number
    settledCount: number
    spinCount: number
}

export function buildMonthlyTicket(month: string, debts: Debt[], days: GroupDay[]): MonthlyTicket {
    const tribunal = computeTribunal(debts)
    const inMonth = days.filter((day) => day.day.startsWith(month))

    const lent = new Map<string, TribunalSeat>()
    for (const debt of debts) {
        if (!debt.created_at.startsWith(month) || debt.currency !== tribunal.currency) continue
        const seat = lent.get(debt.creditor_id) ?? { userId: debt.creditor_id, profile: debt.creditor, cents: 0 }
        lent.set(debt.creditor_id, { ...seat, cents: seat.cents + amountToCents(Number(debt.amount)) })
    }

    // The same song dropped on different days adds up.
    const songs = new Map<string, NonNullable<MonthlyTicket['anthem']>>()
    for (const day of inMonth) {
        for (const { drop, userId, points } of rankDrops(day)) {
            const key = drop.song_id ?? `${drop.title}|${drop.artist ?? ''}`.toLowerCase()
            const previous = songs.get(key)
            songs.set(key, previous ? { ...previous, points: previous.points + points } : { title: drop.title, artist: drop.artist, droppedBy: userId, points })
        }
    }
    const anthem = Array.from(songs.values()).sort((a, b) => b.points - a.points)[0]

    return {
        month,
        tribunal,
        patron: Array.from(lent.values()).sort((a, b) => b.cents - a.cents)[0] ?? null,
        anthem: anthem && anthem.points > 0 ? anthem : null,
        dropCount: inMonth.reduce((sum, day) => sum + Object.keys(day.drops).length, 0),
        settledCount: debts.filter((debt) => debt.status === 'paid' && debt.updated_at.startsWith(month)).length,
        spinCount: inMonth.reduce((sum, day) => sum + Object.values(day.spins).flat().length, 0),
    }
}

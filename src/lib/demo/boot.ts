// ============================================================
// Demo mode: swaps the methods of every service for in-memory versions before the
// app renders. Pages, hooks and components run unchanged. Anything without a demo
// version answers with a friendly error, and Firestore is already terminated
// (see lib/firebase/client), so nothing can reach the real project.
// ============================================================
import type { User } from 'firebase/auth'
import { changelogService } from '@features/changelog/services/changelog.service'
import { computeMonthly } from '@lib/demo/stats'
import { amountToCents, centsToAmount, settleOpenDebts } from '@features/debts/split'
import { albumsService } from '@features/music/services/albums.service'
import { reportsService } from '@features/reports/services/reports.service'
import { groupActivityService } from '@features/social/services/activity-feed.service'
import { groupInvitationsService } from '@features/social/services/group-invitations.service'
import { songSocialService } from '@features/social/services/social.service'
import * as data from '@lib/demo/data'
import { exitDemo } from '@lib/demo/flag'
import { resolveDemoMedia } from '@lib/demo/media'
import { provideDemoMedia } from '@lib/firebase/client'
import { accountRequestsService } from '@services/account-requests.service'
import { authService } from '@services/auth.service'
import { debtProService } from '@services/debt-pro.service'
import { debtsService, summarizeBalances, type CreateDebtInput } from '@services/debts.service'
import { favoritesService } from '@services/favorites.service'
import { filesService } from '@services/files.service'
import { friendsService } from '@services/friends.service'
import { seedGroupDays } from '@services/group-days.service'
import { groupsService } from '@services/groups.service'
import { lyricsService } from '@services/lyrics.service'
import { notificationsService } from '@services/notifications.service'
import { playlistsService } from '@services/playlists.service'
import { postsService } from '@services/posts.service'
import { matchesProfile, profileService } from '@services/profile.service'
import { pushService } from '@services/push.service'
import { sharedLinksService } from '@services/shared-links.service'
import { songsService } from '@services/songs.service'
import { usageService } from '@services/usage.service'
import type { Debt, DebtCurrency, GroupSettlementTransfer, Song } from '@/types'

const NOT_SAVED = 'En la demo esto no se guarda.'
const now = () => new Date().toISOString()

/** Replaces every method: the demo version, the original if it is in `keep`, or a polite refusal. */
function seal<T extends object>(service: T, demo: Partial<T>, keep: Array<keyof T> = []): void {
    for (const key of Object.keys(service) as Array<keyof T>) {
        if (typeof service[key] !== 'function' || keep.includes(key)) continue
        const refuse = () => Promise.reject(new Error(NOT_SAVED))
        service[key] = demo[key] ?? (refuse as T[keyof T])
    }
}

function find<T extends { id: string }>(items: T[], id: string): T {
    const item = items.find((entry) => entry.id === id)
    if (!item) throw new Error('Esto ya no existe.')
    return item
}

// ------------------------------------------------------------ session and group

seal(authService, {
    clearStoredSession: () => undefined,
    getSession: async () => ({ uid: data.ME, email: 'nora@ejemplo.com' }) as User,
    subscribe: () => () => undefined,
    ensureProfile: async () => data.people[0],
    logout: async () => exitDemo(),
    hardResetClientState: async () => exitDemo(),
})

seal(groupsService, {
    getGroups: async () => [data.group],
    getMyGroups: async () => [data.group],
    getGroup: async () => data.group,
    getGroupMembers: async () => data.members,
    isMember: async () => true,
    getMyRole: async () => 'owner',
})

seal(profileService, {
    getProfile: async (id) => find(data.people, id),
    searchProfiles: async () => [],
})

// ------------------------------------------------------------ music

const copySongs = () => data.songs.map((song) => ({ ...song }))
const songsWhere = (test: (song: Song) => boolean) => copySongs().filter(test)

seal(songsService, {
    getSongs: async () => copySongs(),
    getSongsByIds: async (ids) => songsWhere((song) => ids.includes(song.id)),
    getSongsByOwner: async (_group, owner) => songsWhere((song) => song.uploaded_by === owner),
    getSongsByArtist: async (artist) => songsWhere((song) => song.uploaded_by === artist),
    getSong: async (id) => ({ ...find(data.songs, id) }),
})

const setFavorite = (id: string, value: boolean) => {
    find(data.songs, id).is_favorite = value
}
seal(favoritesService, {
    getFavorites: async () => songsWhere((song) => !!song.is_favorite),
    addFavorite: async (_user, id) => setFavorite(id, true),
    removeFavorite: async (_user, id) => setFavorite(id, false),
    isFavorite: async (_user, id) => !!find(data.songs, id).is_favorite,
})

seal(albumsService, { listRows: async () => ({ available: true, rows: [] }) })
seal(playlistsService, {
    getPlaylists: async () => data.playlists,
    getPlaylist: async (id) => find(data.playlists, id),
    getPlaylistIdsWithSong: async (songId) => data.playlists.filter((list) => list.songs?.some((entry) => entry.song_id === songId)).map((list) => list.id),
})
seal(
    lyricsService,
    { getLyrics: async () => null, listVersions: async () => [], listProposals: async () => [], getTranslation: async () => null },
    ['buildAutoDraft', 'canTranslate', 'hasTimestamps', 'parseTimedLyrics']
)
seal(songSocialService, {
    getSongSocial: async () => ({
        likesCount: 3,
        likedByMe: false,
        comments: [],
        likedCommentIds: [],
        commentLikeCounts: {},
        reactionCounts: { fire: 2, heart: 1, headphones: 1 },
        reactionByMe: null,
    }),
})

// ------------------------------------------------------------ debts (fully working, in memory)

let nextDebt = 100
const listDebts = () => data.debts.map((debt) => ({ ...debt })).sort((a, b) => b.created_at.localeCompare(a.created_at))
const openDebts = () => data.debts.filter((debt) => debt.status !== 'paid')

function addDebt(input: CreateDebtInput): Debt {
    const debt: Debt = {
        id: `demo-debt-${(nextDebt += 1)}`,
        group_id: data.GROUP_ID,
        creditor_id: input.creditorId,
        debtor_id: input.debtorId,
        amount: input.amount,
        currency: input.currency,
        concept: input.concept,
        status: 'pending',
        amount_paid: 0,
        created_by: data.ME,
        due_date: input.dueDate ?? null,
        created_at: now(),
        updated_at: now(),
        creditor: data.personById.get(input.creditorId),
        debtor: data.personById.get(input.debtorId),
    }
    data.debts.push(debt)
    return { ...debt }
}

const pay: typeof debtsService.registerPayment = async (target, recordedBy, input) => {
    const debt = find(data.debts, target.id)
    const pending = amountToCents(debt.amount) - amountToCents(debt.amount_paid)
    const cents = Math.min(amountToCents(input.amount), pending)
    if (cents <= 0) throw new Error('El importe del pago debe ser mayor que cero.')
    debt.amount_paid = centsToAmount(amountToCents(debt.amount_paid) + cents)
    debt.status = cents === pending ? 'paid' : 'partial'
    debt.updated_at = now()
    const payment = {
        id: `demo-payment-${Date.now()}`,
        debt_id: debt.id,
        amount: centsToAmount(cents),
        note: input.note ?? null,
        paid_by: debt.debtor_id,
        recorded_by: recordedBy,
        created_at: now(),
        payer: debt.debtor,
    }
    data.payments.push(payment)
    return { payment, receiptFailed: false, settled: debt.status === 'paid' }
}

seal(debtsService, {
    getDebts: async () => listDebts(),
    getDebt: async (id) => ({ ...find(data.debts, id), payments: data.payments.filter((payment) => payment.debt_id === id) }),
    getCapabilities: async () => ({ groupDebts: true }),
    createDebt: async (_group, input) => addDebt(input),
    createDebts: async (_group, inputs) => ({ created: inputs.map(addDebt), failed: [] }),
    updateDebt: async (target, input) => {
        const debt = find(data.debts, target.id)
        Object.assign(debt, { amount: input.amount, concept: input.concept, currency: input.currency, updated_at: now() })
    },
    deleteDebt: async (id) => {
        data.debts.splice(data.debts.indexOf(find(data.debts, id)), 1)
    },
    playDebt: async (target, actorId, play) => {
        const debt = find(data.debts, target.id)
        if (play.doubled) Object.assign(debt, { amount: centsToAmount(amountToCents(debt.amount) + play.cents), updated_at: now() })
        else await pay(debt, actorId, { amount: centsToAmount(play.cents), note: 'Ruleta: doble o nada' })
    },
    registerPayment: pay,
    markAsPaid: (debt, recordedBy) => pay(debt, recordedBy, { amount: centsToAmount(amountToCents(debt.amount) - amountToCents(debt.amount_paid)), note: 'Saldada' }),
    getGroupSummary: async () => summarizeBalances(data.debts),
})

seal(
    debtProService,
    {
        getReminderConfig: async () => null,
        getPaymentPlan: async () => [],
        getSettlementPlan: async () =>
            settleOpenDebts(openDebts()).flatMap((bucket) =>
                bucket.transfers.map(
                    (transfer): GroupSettlementTransfer => ({
                        from_user_id: transfer.fromId,
                        to_user_id: transfer.toId,
                        amount: centsToAmount(transfer.cents),
                        currency: bucket.currency as DebtCurrency,
                    })
                )
            ),
        getMonthlySummary: async () => computeMonthly(data.debts, data.payments).summary,
        getFinancialHealth: async () => computeMonthly(data.debts, data.payments).health,
        getOverdueAmount: async () => 0,
        listGoals: async () => [],
        listBadges: async () => [],
        listGroupPermissions: async () => [],
    },
    ['buildReminderText']
)

// ------------------------------------------------------------ social and the rest

const like = (id: string, delta: number) => {
    const post = find(data.posts, id)
    post.like_count = (post.like_count ?? 0) + delta
    post.liked_by_me = delta > 0
}
seal(postsService, {
    listFeed: async ({ before, limit = 20 }) => (before ? [] : data.posts.slice(0, limit).map((post) => ({ ...post }))),
    likePost: async (id) => like(id, 1),
    unlikePost: async (id) => like(id, -1),
})
seal(friendsService, {
    listIncoming: async () => [],
    listOutgoing: async () => [],
    listFriends: async () => data.friendships,
    searchPeople: async (query) => data.people.filter((person) => person.id !== data.ME && matchesProfile(person, query)),
    getRequestsBetween: async () => [],
    getRelationship: async () => ({ kind: 'none' }),
})
seal(notificationsService, {
    listForUser: async () => data.notifications.map((item) => ({ ...item })),
    countUnread: async () => data.notifications.filter((item) => !item.read).length,
    markAsRead: async (id) => {
        find(data.notifications, id).read = true
    },
    markAllAsRead: async () => data.notifications.forEach((item) => (item.read = true)),
    remove: async (id) => {
        data.notifications.splice(data.notifications.indexOf(find(data.notifications, id)), 1)
    },
})
seal(groupInvitationsService, {
    listIncoming: async () => [],
    listGroupInvitations: async () => [],
    listMyRoles: async () => ({ [data.GROUP_ID]: 'owner' }),
    listInviteTargets: async () => [],
})
seal(groupActivityService, { list: async () => [], create: async () => undefined, resolveSongGroupId: async () => data.GROUP_ID })
seal(filesService, { getFiles: async () => [] })
seal(reportsService, {
    list: async () => [],
    getById: async () => null,
    getViewerAccess: async () => ({ isAdmin: false }),
    listMyAdminNotifications: async () => [],
    getUnreadAdminNotificationsCount: async () => 0,
})
seal(accountRequestsService, { listPending: async () => [], listApprovedOutside: async () => [] })
seal(pushService, { prepare: () => undefined, status: async () => 'unsupported', sync: async () => undefined, disable: async () => undefined, notify: () => undefined })
seal(sharedLinksService, { resolveToken: async () => null }, ['buildShareUrl'])
seal(usageService, {})
seal(changelogService, {}, ['list', 'getCurrentVersion', 'readGeneratedFile'])

provideDemoMedia(resolveDemoMedia)
seedGroupDays(data.GROUP_ID, data.buildDays())

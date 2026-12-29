// ============================================================
// Demo group: invented people, songs and debts. Dates are relative to today so
// the demo never looks abandoned.
// ============================================================
import { dayKey, shiftDay } from '@features/group-life/day'
import type { Chronicle, ChronicleEntry } from '@features/chronicles/types'
import type { DailyDrop, GroupDay, ReactionKind } from '@features/group-life/types'
import { DEMO_SECONDS, DEMO_TRACKS, demoCover } from '@lib/demo/media'
import type { AppNotification, Debt, DebtPayment, Friendship, Group, GroupMember, Playlist, Post, Profile, Song } from '@/types'

export const ME = 'demo-nora'
export const GROUP_ID = 'demo-group'

const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString()

const person = (id: string, display_name: string, username: string, bio: string): Profile => ({
    id: `demo-${id}`,
    display_name,
    username,
    bio,
    avatar_url: null,
    is_approved: true,
    created_at: ago(400),
    updated_at: ago(20),
})

export const people: Profile[] = [
    person('nora', 'Nora Vidal', 'noravidal', 'Pongo música en los viajes largos y organizo las cenas.'),
    person('leo', 'Leo Santos', 'leosantos', 'Mañana te lo paso, de verdad.'),
    person('marta', 'Marta Ruiz', 'martaruiz', 'Siempre llevo yo la tarjeta.'),
    person('ivan', 'Iván Cano', 'ivancano', 'Bajo, sintes y siestas.'),
    person('sofia', 'Sofía Prat', 'sofiaprat', 'Listas para cada estado de ánimo.'),
    person('dani', 'Dani Mora', 'danimora', 'Llego tarde, pero llego con hielo.'),
]
const [nora, leo, marta, ivan, sofia, dani] = people
export const personById = new Map(people.map((item) => [item.id, item]))

export const group: Group = {
    id: GROUP_ID,
    name: 'Los del Sótano',
    description: 'Ensayos, cenas y cuentas pendientes.',
    avatar_url: null,
    created_by: nora.id,
    member_ids: people.map((item) => item.id),
    created_at: ago(380),
    updated_at: ago(2),
}

export const members: GroupMember[] = people.map((profile, index) => ({
    id: `${GROUP_ID}_${profile.id}`,
    group_id: GROUP_ID,
    user_id: profile.id,
    role: index === 0 ? 'owner' : index === 2 ? 'admin' : 'member',
    joined_at: ago(380 - index * 12),
    profile,
}))

const song = (index: number, title: string, artist: Profile, album: string | null, favorite = false): Song => {
    const track = DEMO_TRACKS[index]
    return {
        id: `demo-song-${track.id}`,
        group_id: GROUP_ID,
        uploaded_by: artist.id,
        title,
        artist_name: artist.display_name,
        album_name: album,
        album_id: null,
        cover_url: demoCover(track.id),
        audio_url: `demo:audio/${track.id}`,
        duration_seconds: DEMO_SECONDS,
        file_size: DEMO_SECONDS * 44_100,
        mime_type: 'audio/wav',
        created_at: ago(index * 3 + 1),
        uploader: artist,
        owners: [],
        artist_credits: [
            { id: `credit-${track.id}`, song_id: `demo-song-${track.id}`, position: 0, profile_id: artist.id, artist_name: null, added_by: artist.id, created_at: ago(index * 3 + 1), profile: artist },
        ],
        is_favorite: favorite,
    }
}

export const songs: Song[] = [
    song(0, 'Persiana a medias', ivan, 'Barrio de noche', true),
    song(1, 'Último búho', sofia, 'Barrio de noche'),
    song(2, 'Te debo una', leo, null),
    song(3, 'Verano en el trastero', dani, null, true),
    song(4, 'Bizum de madrugada', nora, 'Barrio de noche'),
    song(5, 'Azotea 4B', marta, null),
    song(6, 'No me da la vida', ivan, null),
    song(7, 'Ruido de nevera', sofia, null, true),
]

const debt = (id: number, creditor: Profile, debtor: Profile, amount: number, concept: string, days: number, paid = 0, updated = days): Debt => ({
    id: `demo-debt-${id}`,
    group_id: GROUP_ID,
    creditor_id: creditor.id,
    debtor_id: debtor.id,
    amount,
    currency: 'EUR',
    concept,
    status: paid >= amount ? 'paid' : paid > 0 ? 'partial' : 'pending',
    amount_paid: paid,
    created_by: creditor.id,
    due_date: null,
    created_at: ago(days, 2),
    updated_at: ago(updated, 1),
    creditor,
    debtor,
})

/** Fuel and food of the trip: one bill, everybody's part inside. */
const ofTrip = (item: Debt, expense: string, total: number): Debt => ({ ...item, expense: { id: `demo-expense-${expense}`, total, people: 6, paid_by: [item.creditor_id] }, chronicle_id: 'demo-chronicle-1' })

export const debts: Debt[] = [
    debt(1, marta, leo, 34.5, 'Cena del japonés', 5),
    debt(2, nora, leo, 18, 'Entradas del concierto', 9, 6, 3),
    debt(3, marta, dani, 22.75, 'Hielo, limones y todo lo demás', 2),
    debt(4, ivan, nora, 4, 'Cafés del ensayo', 1),
    debt(5, marta, sofia, 12.4, 'Taxi compartido', 6),
    debt(6, nora, dani, 5, 'Cuerdas de guitarra', 12),
    debt(7, sofia, leo, 9.9, 'Regalo de Iván', 15),
    debt(8, ivan, sofia, 16, 'Alquiler del local', 20, 16, 0),
    debt(9, nora, marta, 27.3, 'Compra del finde', 18, 27.3, 4),
    ...[nora, leo, ivan, sofia, dani].map((person, index) => ofTrip(debt(20 + index, marta, person, 15.5, 'Gasolina a Cabo de Gata', 21, index === 0 ? 15.5 : 0), 'gasolina', 93)),
    ...[leo, marta, ivan, sofia, dani].map((person, index) => ofTrip(debt(30 + index, nora, person, 9.2, 'La compra del camping', 22, index > 1 ? 9.2 : 0), 'compra', 55.2)),
]

export const payments: DebtPayment[] = [
    { id: 'demo-payment-1', debt_id: 'demo-debt-2', amount: 6, note: 'Un primer empujón', paid_by: leo.id, recorded_by: leo.id, created_at: ago(3), payer: leo },
    { id: 'demo-payment-2', debt_id: 'demo-debt-8', amount: 16, note: 'Saldada', paid_by: sofia.id, recorded_by: sofia.id, created_at: ago(0, 3), payer: sofia },
    { id: 'demo-payment-3', debt_id: 'demo-debt-9', amount: 27.3, note: 'Saldada', paid_by: marta.id, recorded_by: marta.id, created_at: ago(4), payer: marta },
]

const post = (id: number, author: Profile, content: string, hours: number, likes: number, liked = false): Post => ({
    id: `demo-post-${id}`,
    user_id: author.id,
    content,
    visibility: 'group',
    group_id: GROUP_ID,
    created_at: ago(0, hours),
    author,
    group: { id: GROUP_ID, name: group.name },
    like_count: likes,
    liked_by_me: liked,
})

export const posts: Post[] = [
    post(1, dani, 'El sábado ensayo a las 19:00. Yo a las 19:40, pero con hielo.', 4, 3, true),
    post(2, sofia, 'He subido la mezcla nueva de «Último búho». Con auriculares, por favor.', 22, 4),
    post(3, leo, 'Esta semana me pongo al día con las cuentas. Captura si quieres.', 31, 5),
]

export const playlists: Playlist[] = [
    {
        id: 'demo-playlist-1',
        group_id: GROUP_ID,
        created_by: sofia.id,
        name: 'Carretera y manta',
        description: 'Para viajes de más de dos horas.',
        cover_url: null,
        created_at: ago(30),
        updated_at: ago(3),
        creator: sofia,
        song_count: 4,
        preview_song_ids: songs.slice(0, 4).map((item) => item.id),
        songs: songs.slice(0, 4).map((item, position) => ({
            id: `demo-playlist-1_${item.id}`,
            playlist_id: 'demo-playlist-1',
            song_id: item.id,
            position,
            added_by: sofia.id,
            added_at: ago(30 - position),
            song: item,
        })),
    },
]

export const friendships: Friendship[] = [leo, marta, sofia].map((friend) => ({
    id: `demo-friend-${friend.id}`,
    user_a: ME,
    user_b: friend.id,
    created_from_request: null,
    created_at: ago(200),
    friend_profile: friend,
}))

export const notifications: AppNotification[] = [
    {
        id: 'demo-notification-1',
        user_id: ME,
        group_id: GROUP_ID,
        type: 'debt_created',
        title: 'Nueva deuda',
        body: 'Iván Cano te ha apuntado 4,00 € por "Cafés del ensayo"',
        read: false,
        resource_type: 'debt',
        resource_id: 'demo-debt-4',
        created_at: ago(1),
    },
    {
        id: 'demo-notification-2',
        user_id: ME,
        group_id: GROUP_ID,
        type: 'song_added',
        title: 'Canción nueva',
        body: 'Iván Cano ha subido "Persiana a medias"',
        read: true,
        resource_type: 'song',
        resource_id: songs[0].id,
        created_at: ago(1, 4),
    },
]

// ------------------------------------------------------------ stories

const tripDay = (offset: number) => shiftDay(dayKey(), -24 + offset)

export const chronicles: Chronicle[] = [
    {
        id: 'demo-chronicle-1',
        group_id: GROUP_ID,
        title: 'Tres días sin cobertura',
        kind: 'viaje',
        place: 'Cabo de Gata',
        starts_on: tripDay(0),
        ends_on: tripDay(2),
        cover_path: 'demo:photo/coche',
        song_ids: [songs[3].id, songs[5].id, songs[0].id],
        created_by: marta.id,
        author_ids: [marta.id, ivan.id, nora.id],
        entry_count: 4,
        created_at: ago(21),
        updated_at: ago(20),
    },
    {
        id: 'demo-chronicle-2',
        group_id: GROUP_ID,
        title: 'La noche del apagón',
        kind: 'cena',
        place: 'Casa de Dani',
        starts_on: shiftDay(dayKey(), -63),
        ends_on: null,
        cover_path: null,
        song_ids: [songs[7].id],
        created_by: dani.id,
        author_ids: [dani.id],
        entry_count: 1,
        created_at: ago(62),
        updated_at: ago(62),
    },
]

const entry = (id: number, author: Profile, day: string, text: string, photos: ChronicleEntry['photos'], songId: string | null = null, chronicleId = 'demo-chronicle-1'): ChronicleEntry => ({
    id: `demo-entry-${id}`,
    chronicle_id: chronicleId,
    group_id: GROUP_ID,
    user_id: author.id,
    day,
    text,
    photos,
    song_id: songId,
    created_at: `${day}T20:0${id}:00.000Z`,
    updated_at: `${day}T20:0${id}:00.000Z`,
})

export const chronicleEntries: ChronicleEntry[] = [
    entry(1, marta, tripDay(0), 'Salimos con dos horas de retraso porque Leo bajó sin saco. A la altura de Almería se fue el mapa y nadie dijo nada hasta que se acabó el asfalto.', [{ path: 'demo:photo/coche', w: 900, h: 1200 }], songs[3].id),
    entry(2, ivan, tripDay(1), 'Dormimos al lado del coche. A las siete ya no quedaba sombra y el altavoz tenía arena dentro, pero sonaba.', [{ path: 'demo:photo/playa', w: 1200, h: 900 }]),
    entry(3, nora, tripDay(1), 'El arroz lo hizo Sofía en una paella prestada por los del camping. Repetimos todos. Dani también, y luego preguntó de qué era.', [{ path: 'demo:photo/cena', w: 1200, h: 900 }], songs[5].id),
    entry(4, marta, tripDay(2), 'Última mañana en la terraza de la prima de Iván. Se quedó allí la guitarra. Hay que volver a por ella, que era el plan desde el principio.', [{ path: 'demo:photo/terraza', w: 900, h: 1200 }]),
    entry(5, dani, shiftDay(dayKey(), -63), 'Se fue la luz justo al meter la pizza en el horno. Cenamos aceitunas y lo que había en la nevera, antes de que se pusiera malo. A las dos volvió la luz y nadie quiso encenderla.', [], songs[7].id, 'demo-chronicle-2'),
]

// ------------------------------------------------------------ daily drops

const NOTES = ['Para fregar los platos', 'Ponla en el coche', 'No me la quito de la cabeza', 'Esta es la del verano', 'A oscuras y a todo volumen', null]
const KINDS: ReactionKind[] = ['crown', 'fire', 'fire', 'skull']

const dropOf = (item: Song, day: string, hour: number, note: string | null): DailyDrop => ({
    title: item.title,
    artist: item.artist_name,
    link: null,
    note,
    song_id: item.id,
    at: `${day}T${String(hour).padStart(2, '0')}:12:00.000Z`,
})

/** Fixed pattern (no randomness), so every visit tells the same story. */
export function buildDays(): GroupDay[] {
    const today = dayKey()
    return Array.from({ length: 14 }, (_, back) => {
        const day = shiftDay(today, -back)
        const drops: GroupDay['drops'] = {}
        const reactions: GroupDay['reactions'] = {}
        people.forEach((author, index) => {
            // Nora has not dropped today yet: the demo starts with the songs still locked.
            const drops_today = back === 0 ? [1, 2, 3, 4].includes(index) : index === 0 ? back < 6 : (index * 5 + back * 3) % 4 !== 0
            if (drops_today) drops[author.id] = dropOf(songs[(index * 3 + back) % songs.length], day, 8 + index, NOTES[(index + back) % NOTES.length])
        })
        const authors = Object.keys(drops)
        authors.forEach((voter, index) => {
            const target = authors[(index + 1 + (back % 2)) % authors.length]
            if (target !== voter) reactions[voter] = { [target]: KINDS[(index + back) % KINDS.length] }
        })
        const spins: GroupDay['spins'] =
            back === 2
                ? { [dani.id]: [{ id: 'demo-spin-1', at: `${day}T21:40:00.000Z`, mode: 'round', players: [dani.id, leo.id, ivan.id], loser: leo.id, winner: null, cents: 0, currency: 'EUR' }] }
                : back === 5
                  ? { [marta.id]: [{ id: 'demo-spin-2', at: `${day}T20:05:00.000Z`, mode: 'stake', players: [marta.id, sofia.id], loser: sofia.id, winner: marta.id, cents: 200, currency: 'EUR' }] }
                  : {}
        const games: GroupDay['games'] = {}
        people.forEach((player, index) => {
            if (index === 0 ? back > 0 && back < 6 : (index + back) % 3 !== 0) {
                const marks = [0, 1, 2, 3, 4].map((round) => [100, 70, 100, 40, 0][(index * 2 + back + round) % 5])
                games[player.id] = { score: marks.reduce((sum, mark) => sum + mark, 0), marks, at: `${day}T1${index}:30:00.000Z` }
            }
        })
        return { group_id: GROUP_ID, day, drops, reactions, spins, games }
    })
}

import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, Pause, Play, Plus, Shuffle, Upload } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { Avatar } from '@components/common/Avatar'
import { Cover } from '@components/music/Cover'
import { PushCard } from '@components/notifications/PushCard'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { SectionHeader } from '@components/ui/PageHeader'
import { StretchTitle } from '@components/ui/StretchTitle'
import { ChronicleCover } from '@features/chronicles/components/ChronicleCover'
import { useChronicles } from '@features/chronicles/hooks'
import { computeMyBalances } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { MAX_SCORE, standings } from '@features/game/quiz'
import { DailyDrop } from '@features/group-life/components/DailyDrop'
import { Moments } from '@features/group-life/components/Moments'
import { firstNameOf } from '@features/group-life/components/usePeople'
import { useGroupDay } from '@features/group-life/hooks'
import { useGroupMembers, useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useCoverField } from '@features/visuals/coverField'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { ROUTES } from '@lib/constants'
import { cn, formatMoney, formatRelative } from '@lib/utils'
import { debtsService } from '@services/debts.service'
import { postsService } from '@services/posts.service'
import type { Song } from '@/types'

const moreLink = 'inline-flex min-h-[2.75rem] items-center gap-1 text-[15px] font-semibold text-white underline-offset-4 hover:underline'

const DashboardPage: React.FC = () => {
    const { userId } = useAuth()
    const { hasGroup } = useActiveGroup()
    const setQueue = usePlayerStore((state) => state.setQueue)
    const { data: songs, isLoading, error, refetch } = useGroupSongs()
    const recent = useMemo(() => (songs ?? []).slice(0, 12), [songs])

    const { data: posts } = useQuery({
        queryKey: ['posts', 'feed'],
        queryFn: () => postsService.listFeed({ limit: 20, viewerId: userId! }),
        enabled: !!userId,
    })

    return (
        <div className="page-shell animate-fade-in">
            <div>
            <h1 className="sr-only">Inicio</h1>
            {!hasGroup ? (
                <NoGroup />
            ) : isLoading ? (
                <Skeleton className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/9]" />
            ) : error && !songs ? (
                <ErrorNotice title="No pudimos cargar vuestra música" error={error} onRetry={() => void refetch()} />
            ) : recent.length === 0 ? (
                <NoSongs />
            ) : (
                <Hero songs={songs ?? []} />
            )}
            </div>

            <PushCard dismissible />

            {recent.length > 1 ? (
                <section>
                    <SectionHeader
                        title="Recién subidas"
                        action={
                            <Link to={ROUTES.MUSIC} className={moreLink}>
                                Ver todas <ArrowRight className="h-4 w-4" />
                            </Link>
                        }
                    />
                    <div className="scroller-x">
                        {recent.map((song, index) => (
                            <button key={song.id} type="button" onClick={() => setQueue(recent, index)} className="group w-36 shrink-0 text-left sm:w-40" aria-label={`Reproducir ${song.title}, de ${song.artist_name}`}>
                                <Cover src={song.cover_url} alt="" seed={song.id} sizes="160px" className="aspect-square w-full rounded-lg transition-transform duration-200 group-active:scale-[0.97]" />
                                <span className="mt-2 block truncate text-[15px] font-semibold text-white">{song.title}</span>
                                <span className="block truncate text-sm text-gray-400">{song.artist_name}</span>
                            </button>
                        ))}
                    </div>
                </section>
            ) : null}

            {hasGroup ? <DailyDrop /> : null}
            {hasGroup ? <GameRow /> : null}
            {hasGroup ? <LatestChronicle /> : null}
            {hasGroup ? <BalanceRow /> : null}
            {hasGroup ? <Moments /> : null}

            {posts && posts.length > 0 ? (
                <section>
                    <SectionHeader
                        title="En el tablón"
                        action={
                            <Link to={ROUTES.SOCIAL} className={moreLink}>
                                Ver todo <ArrowRight className="h-4 w-4" />
                            </Link>
                        }
                    />
                    <ul>
                        {posts.slice(0, 3).map((post) => (
                            <li key={post.id} className="border-b border-white/[0.1] last:border-0">
                                <Link to={ROUTES.SOCIAL} className="flex items-start gap-3 py-3.5">
                                    <Avatar src={post.author?.avatar_url} name={post.author?.display_name} size="md" />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-baseline gap-2">
                                            <span className="truncate text-[15px] font-semibold text-white">{post.author?.display_name ?? 'Alguien'}</span>
                                            <span className="shrink-0 text-sm text-gray-500">{formatRelative(post.created_at)}</span>
                                        </span>
                                        <span className="mt-0.5 block text-[15px] leading-snug text-gray-300 truncate-2">{post.content}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}
        </div>
    )
}

/** The record on the table: what is playing, or the last song somebody uploaded. */
const Hero: React.FC<{ songs: Song[] }> = ({ songs }) => {
    const setQueue = usePlayerStore((state) => state.setQueue)
    const current = useAdvancedPlayerStore((state) => state.currentSong)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const toggle = useAdvancedPlayerStore((state) => state.togglePlayPause)
    const openPlayer = useAdvancedPlayerStore((state) => state.toggleFullPlayer)
    const isFull = useAdvancedPlayerStore((state) => state.isFullPlayer)
    const isWide = useMediaQuery('(min-width: 768px)')
    const latest = songs[0]
    const song = current ?? latest
    const field = useCoverField(song.cover_url, song.id)

    // One tap to hear the whole library in a fresh random order.
    const shuffle = () => {
        const pool = [...songs]
        for (let i = pool.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[pool[i], pool[j]] = [pool[j], pool[i]]
        }
        setQueue(pool, 0)
    }

    return (
        <section data-field style={field} className="overflow-hidden rounded-xl bg-background p-4 text-white transition-colors duration-300 md:grid md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:items-end md:gap-7 md:p-6" aria-label={current ? 'Lo que suena' : 'La última canción subida'}>
            <button type="button" onClick={() => (current ? openPlayer(true) : setQueue(songs, 0))} className="block w-[58%] md:w-full" aria-label={current ? 'Abrir el reproductor' : `Reproducir ${song.title}`}>
                <Cover src={song.cover_url} alt="" seed={song.id} sizes="(min-width: 768px) 240px, 55vw" className="aspect-square w-full rounded-lg" />
            </button>
            <div className="mt-4 min-w-0 md:mt-0">
                <StretchTitle text={song.title} live={!!current && isPlaying && !isFull} max={isWide ? 92 : 72} />
                <p className="mt-1.5 truncate text-[17px] font-medium">{song.artist_name}</p>
                <div className="mt-4 flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => (current ? void toggle() : setQueue(songs, 0))}
                        className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-black transition-transform duration-150 active:scale-95"
                        aria-label={current && isPlaying ? 'Pausar' : 'Reproducir'}
                    >
                        {current && isPlaying ? <Pause className="h-6 w-6 fill-current" /> : <Play className="ml-0.5 h-6 w-6 fill-current" />}
                    </button>
                    {songs.length > 1 ? (
                        <button type="button" onClick={shuffle} className="inline-flex min-h-[3.5rem] items-center gap-2 rounded-full border border-white/50 px-5 text-[15px] font-semibold text-white transition-colors duration-150 active:bg-white/10">
                            <Shuffle className="h-[18px] w-[18px]" />
                            Ponlo todo en aleatorio
                        </button>
                    ) : null}
                </div>
            </div>
        </section>
    )
}

const NoGroup: React.FC = () => (
    <section className="rounded-xl bg-white/[0.06] p-5">
        <h2 className="page-title text-balance">Primero, tu gente</h2>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-gray-400">La música, las crónicas y las cuentas viven dentro de un grupo. Crea el tuyo o abre el enlace de invitación que te hayan mandado.</p>
        <Link to={`${ROUTES.GROUPS}?nuevo=1`} className="btn-primary mt-5 w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Crear un grupo
        </Link>
    </section>
)

const NoSongs: React.FC = () => (
    <section className="rounded-xl bg-white/[0.06] p-5">
        <h2 className="page-title text-balance">Aquí falta vuestra música</h2>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-gray-400">Sube la primera canción y todo el grupo podrá escucharla.</p>
        <Link to={`${ROUTES.MUSIC}?subir=1`} className="btn-primary mt-5 w-full sm:w-auto">
            <Upload className="h-4 w-4" />
            Subir una canción
        </Link>
    </section>
)

const GameRow: React.FC = () => {
    const { groupId } = useActiveGroup()
    const { userId } = useAuth()
    const { day, myGame } = useGroupDay()
    const { data: members } = useGroupMembers(groupId)
    const leader = standings([day])[0]
    const leaderName = leader?.userId === userId ? 'tú' : firstNameOf(members?.find((member) => member.user_id === leader?.userId)?.profile?.display_name)
    return (
        <Link to={ROUTES.GAME} className="flex min-h-[5.5rem] items-center gap-4 rounded-xl bg-white p-4 text-black transition-transform duration-150 active:scale-[0.99]">
            <span aria-hidden="true" className="flex h-10 items-center gap-[3px]">
                {[14, 30, 40, 22, 34, 12].map((height, index) => (
                    <span key={index} className={cn('w-[5px]', index < 2 ? 'bg-black' : 'bg-black/35')} style={{ height }} />
                ))}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-headline text-xl font-extrabold leading-tight">{myGame ? `${myGame.score} de ${MAX_SCORE} puntos` : '¿Cuál es?'}</span>
                <span className="block text-[15px] leading-snug">
                    {leader ? leaderName === 'tú' ? 'Hoy vas en cabeza.' : `Hoy va en cabeza ${leaderName}, con ${leader.score}.` : 'Adivina cinco canciones vuestras en dos segundos.'}
                </span>
            </span>
            <ChevronRight className="h-6 w-6 shrink-0" />
        </Link>
    )
}

const LatestChronicle: React.FC = () => {
    const { data } = useChronicles()
    if (!data) return null
    const latest = data[0]
    return (
        <section>
            <SectionHeader
                title="Crónicas"
                action={
                    <Link to={latest ? ROUTES.CHRONICLES : `${ROUTES.CHRONICLES}?nueva=1`} className={moreLink}>
                        {latest ? 'Ver todas' : 'Empezar una'} <ArrowRight className="h-4 w-4" />
                    </Link>
                }
            />
            {latest ? (
                <Link to={ROUTES.CHRONICLE(latest.id)} className="block rounded-xl">
                    <ChronicleCover chronicle={latest} className="aspect-[4/3] sm:aspect-[16/9]" titleClassName="text-[clamp(2rem,9.5vw,3.75rem)]" />
                </Link>
            ) : (
                <p className="text-[15px] leading-relaxed text-gray-400">El último viaje, la última cena, la noche aquella. Contadlo entre todos, con fotos y la música que sonaba.</p>
            )}
        </section>
    )
}

const BalanceRow: React.FC = () => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { data: debts } = useQuery({
        queryKey: ['debts', groupId],
        queryFn: () => debtsService.getDebts(groupId!),
        enabled: !!groupId,
    })
    // Same computation as the Cuentas page (from the debt list, in cents, main currency first).
    const balance = debts ? computeMyBalances(debts, userId)[0] : undefined
    const net = balance?.netCents ?? 0
    return (
        <Link to={ROUTES.DEBTS} className="flex min-h-[4.5rem] items-center gap-3 border-y border-white/[0.14] py-3">
            <span className="min-w-0 flex-1 text-base font-semibold text-white">{!debts ? 'Cuentas' : net > 0 ? 'Te deben' : net < 0 ? 'Debes' : 'Estás en paz con el grupo'}</span>
            {!debts ? (
                <Skeleton className="h-7 w-24" />
            ) : net !== 0 ? (
                <span className={cn('tabular font-headline text-2xl font-extrabold', net > 0 ? 'text-emerald-300' : 'text-red-300')}>{formatMoney(centsToAmount(Math.abs(net)), balance?.currency)}</span>
            ) : null}
            <ChevronRight className="h-5 w-5 shrink-0 text-gray-500" />
        </Link>
    )
}

export default DashboardPage

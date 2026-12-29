import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Song } from '@/types'
import { Disc3, Edit2, Heart, MoreHorizontal, Music, Pause, Play } from 'lucide-react'
import { songsService } from '@services/songs.service'
import { useAuth } from '@hooks/useAuth'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { usePlayerStore } from '@app/store/player.store'
import { LyricsPanel } from '@components/music/LyricsPanel'
import { SongSocialPanel } from '@features/social/components/SongSocialPanel'
import { Cover } from '@components/music/Cover'
import { EditSongForm } from '@components/music/EditSongForm'
import { SongActionsSheet } from '@components/music/SongActionsSheet'
import { EmptyState } from '@components/ui/EmptyState'
import { ListSkeleton, Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { useCoverField } from '@features/visuals/coverField'
import { StretchTitle } from '@components/ui/StretchTitle'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { getSongAlbumRouteId, getSongMemberCredits } from '@features/music/utils/library'
import { canEditSong } from '@features/music/utils/permissions'
import { useFavoriteToggle } from '@hooks/useFavoriteToggle'
import { ROUTES } from '@lib/constants'
import { cn, formatDate, formatDuration } from '@lib/utils'

const SongDetailPage: React.FC = () => {
    const { songId } = useParams<{ songId: string }>()
    const [searchParams] = useSearchParams()
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()

    const setQueue = usePlayerStore((state) => state.setQueue)
    const setCurrentTime = usePlayerStore((state) => state.setCurrentTime)
    const setPlaying = usePlayerStore((state) => state.setPlaying)
    const togglePlay = usePlayerStore((state) => state.togglePlay)
    const currentSong = usePlayerStore((state) => state.currentSong)

    const [showActions, setShowActions] = useState(false)
    const [editing, setEditing] = useState(false)
    const isPlaying = usePlayerStore((state) => state.isPlaying)
    const appliedTimestampRef = useRef<string | null>(null)
    const communityRef = useRef<HTMLElement | null>(null)

    const queryClient = useQueryClient()
    const { data: song, isLoading } = useQuery({
        queryKey: ['song', songId],
        queryFn: () => songsService.getSong(songId!, userId!),
        enabled: !!songId && !!userId,
        // Opening a song from the library reuses the data we already have (no extra download).
        initialData: () => queryClient.getQueryData<Song[]>(['songs', groupId, userId])?.find((item) => item.id === songId),
        initialDataUpdatedAt: () => queryClient.getQueryState(['songs', groupId, userId])?.dataUpdatedAt,
    })

    const { data: groupSongs } = useQuery({
        queryKey: ['songs', groupId, userId],
        queryFn: () => songsService.getSongs(groupId!, userId!),
        enabled: !!groupId && !!userId,
    })

    const sharedTimestamp = useMemo(() => {
        const raw = searchParams.get('t')
        if (!raw) return null
        const parsed = Number(raw)
        if (!Number.isFinite(parsed) || parsed < 0) return null
        return Math.floor(parsed)
    }, [searchParams])

    const handlePlay = () => {
        if (!song) return

        if (currentSong?.id === song.id) {
            togglePlay()
            return
        }

        if (groupSongs && groupSongs.length > 0) {
            const idx = groupSongs.findIndex((item) => item.id === song.id)
            setQueue(groupSongs, idx >= 0 ? idx : 0)
            return
        }

        setQueue([song], 0)
    }

    const favorite = useFavoriteToggle(song?.id, song?.is_favorite)
    const field = useCoverField(song?.cover_url, song?.id ?? '')
    const isWide = useMediaQuery('(min-width: 768px)')

    useEffect(() => {
        if (!song || sharedTimestamp == null) return

        const key = `${song.id}:${sharedTimestamp}`
        if (appliedTimestampRef.current === key) return
        appliedTimestampRef.current = key

        if (currentSong?.id !== song.id) {
            setQueue([song], 0)
            const timer = window.setTimeout(() => {
                setCurrentTime(sharedTimestamp)
                setPlaying(true)
            }, 220)

            return () => window.clearTimeout(timer)
        }

        setCurrentTime(sharedTimestamp)
        setPlaying(true)
    }, [song, sharedTimestamp, currentSong?.id, setCurrentTime, setPlaying, setQueue])

    // Links such as /music/:id?tab=comentarios jump straight to the community section.
    const wantsCommunity = searchParams.get('tab') === 'comentarios'
    const songReady = !!song
    useEffect(() => {
        if (!wantsCommunity || !songReady) return
        const timer = window.setTimeout(() => communityRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
        return () => window.clearTimeout(timer)
    }, [wantsCommunity, songReady])

    if (isLoading) {
        return (
            <div className="page-shell">
                <PageHeader back title={<span className="sr-only">Canción</span>} />
                <Skeleton className="h-72 w-full rounded-xl" />
                <ListSkeleton count={3} />
            </div>
        )
    }

    if (!song) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.MUSIC} title="Canción" />
                <EmptyState icon={<Music className="h-6 w-6" />} title="No encontramos esta canción" description="Puede que se haya eliminado o que pertenezca a otro grupo." />
            </div>
        )
    }

    const memberCredits = getSongMemberCredits(song)
    const externalCredits = (song.artist_credits ?? []).filter((credit) => !credit.profile_id && credit.artist_name)
    const albumRouteId = getSongAlbumRouteId(song)
    const isCurrent = currentSong?.id === song.id
    const isThisPlaying = isCurrent && isPlaying
    const canEdit = canEditSong(song, userId)

    return (
        <div className="relative">
            <div className="page-shell relative animate-fade-in">
                <PageHeader back title={<span className="sr-only">{song.title}</span>} className="-mb-4" />

                <section data-field style={field} className="overflow-hidden rounded-xl p-4 md:flex md:items-end md:gap-7 md:p-6">
                    <Cover src={song.cover_url} alt="" seed={song.id} sizes="(min-width: 768px) 256px, 55vw" className="aspect-square w-[58%] rounded-lg md:w-64 md:shrink-0" iconClassName="h-14 w-14" />

                    <div className="mt-4 min-w-0 flex-1 md:mt-0">
                        <StretchTitle as="h1" text={song.title} live={isThisPlaying} max={isWide ? 92 : 72} />
                        <p className="mt-1.5 text-[17px] font-medium text-white">
                            {memberCredits.length > 0 || externalCredits.length > 0 ? (
                                <>
                                    {memberCredits.map((artist, index) => (
                                        <React.Fragment key={artist.key}>
                                            {index > 0 ? ', ' : null}
                                            <Link
                                                to={ROUTES.ARTIST(artist.profileId!)}
                                                className="font-bold text-white underline-offset-4 hover:underline"
                                            >
                                                {artist.name}
                                            </Link>
                                        </React.Fragment>
                                    ))}
                                    {externalCredits.map((credit, index) => (
                                        <React.Fragment key={credit.id}>
                                            {memberCredits.length > 0 || index > 0 ? ', ' : null}
                                            {credit.artist_name}
                                        </React.Fragment>
                                    ))}
                                </>
                            ) : (
                                song.artist_name
                            )}
                        </p>
                        {song.album_name ? (
                            albumRouteId ? (
                                <Link to={ROUTES.ALBUM(albumRouteId)} className="mt-1.5 inline-flex items-center gap-1.5 text-[15px] text-gray-300 underline-offset-4 hover:underline">
                                    <Disc3 className="h-4 w-4" />
                                    {song.album_name}
                                </Link>
                            ) : (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[15px] text-gray-300">
                                    <Disc3 className="h-4 w-4" />
                                    {song.album_name}
                                </p>
                            )
                        ) : null}

                        <p className="mt-1.5 text-sm text-gray-300">
                            {formatDuration(song.duration_seconds)}, {song.uploader ? `subida por ${song.uploader.display_name.split(' ')[0]} el ` : ''}
                            {formatDate(song.created_at)}
                        </p>
                    </div>
                </section>

                <div className="flex items-center gap-2">
                    <button onClick={handlePlay} className="btn-primary !min-h-[3.25rem] flex-1 !px-8 !text-base sm:flex-none" aria-label={isThisPlaying ? 'Pausar' : 'Reproducir'}>
                        {isThisPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
                        {isThisPlaying ? 'Pausar' : 'Reproducir'}
                    </button>
                    <button
                        type="button"
                        onClick={favorite.toggle}
                        className={cn('btn-icon !h-[3.25rem] !w-[3.25rem]', favorite.isFavorite && 'text-white')}
                        aria-label={favorite.isFavorite ? 'Quitar de favoritas' : 'Añadir a favoritas'}
                        aria-pressed={favorite.isFavorite}
                    >
                        <Heart className={cn('h-5 w-5 transition-transform', favorite.isFavorite && 'scale-110 fill-current')} />
                    </button>
                    {canEdit ? (
                        <button type="button" onClick={() => setEditing(true)} className="btn-icon !h-[3.25rem] !w-[3.25rem]" aria-label="Editar canción">
                            <Edit2 className="h-5 w-5" />
                        </button>
                    ) : null}
                    <button type="button" onClick={() => setShowActions(true)} className="btn-icon !h-[3.25rem] !w-[3.25rem]" aria-label="Más opciones">
                        <MoreHorizontal className="h-5 w-5" />
                    </button>
                </div>

                {userId ? (
                    <div className="space-y-10 pt-4">
                        <LyricsPanel song={song} userId={userId} canEdit={canEdit} />
                        <section ref={communityRef} className="scroll-mt-[calc(var(--header-h)+0.5rem)]">
                            <SongSocialPanel song={song} userId={userId} groupId={groupId ?? song.group_id} />
                        </section>
                    </div>
                ) : null}
            </div>

            <SongActionsSheet
                song={song}
                open={showActions}
                onClose={() => setShowActions(false)}
                favorite={favorite}
                isCurrent={isCurrent}
                isPlaying={isPlaying}
                onPrimary={handlePlay}
                onEdit={() => setEditing(true)}
                context="detail"
            />
            {editing ? <EditSongForm song={song} onClose={() => setEditing(false)} /> : null}
        </div>
    )
}

export default SongDetailPage

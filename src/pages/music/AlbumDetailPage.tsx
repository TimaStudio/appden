import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Disc3, Play, Shuffle } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { Cover } from '@components/music/Cover'
import { EditSongForm } from '@components/music/EditSongForm'
import { SongCard } from '@components/music/SongCard'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { ListSkeleton, Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { useMusicLibrary } from '@features/music/hooks/useMusicLibrary'
import { findAlbum, formatTotalDuration, randomIndex } from '@features/music/utils/library'
import { useCoverField } from '@features/visuals/coverField'
import { StretchTitle } from '@components/ui/StretchTitle'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { ROUTES } from '@lib/constants'
import type { Song } from '@/types'

const AlbumDetailPage: React.FC = () => {
    const { albumId = '' } = useParams<{ albumId: string }>()
    const { albums, isLoading, error, songsQuery } = useMusicLibrary()
    const setQueue = usePlayerStore((state) => state.setQueue)
    const isShuffle = useAdvancedPlayerStore((state) => state.isShuffle)
    const toggleShuffle = useAdvancedPlayerStore((state) => state.toggleShuffle)
    const [editingSong, setEditingSong] = useState<Song | null>(null)

    const album = findAlbum(albums, decodeURIComponent(albumId))
    const field = useCoverField(album?.coverUrl, album?.coverSeed ?? albumId)
    const isWide = useMediaQuery('(min-width: 768px)')

    if (isLoading) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.ALBUMS} title="Álbum" />
                <Skeleton className="h-72 w-full rounded-xl" />
                <ListSkeleton count={5} />
            </div>
        )
    }

    if (error) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.ALBUMS} title="Álbum" />
                <ErrorNotice title="No pudimos cargar el álbum" error={error} onRetry={() => void songsQuery.refetch()} />
            </div>
        )
    }

    if (!album) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.ALBUMS} title="Álbum" />
                <EmptyState icon={<Disc3 className="h-6 w-6" />} title="No encontramos este álbum" description="Puede que se haya renombrado o que ya no tenga canciones." />
            </div>
        )
    }

    const playAll = (shuffle: boolean) => {
        if (album.songs.length === 0) return
        if (shuffle !== isShuffle) toggleShuffle()
        setQueue(album.songs, shuffle ? randomIndex(album.songs.length) : 0)
    }

    const meta = [album.year, `${album.songs.length} ${album.songs.length === 1 ? 'canción' : 'canciones'}`, formatTotalDuration(album.durationSeconds)]
        .filter(Boolean)
        .join(', ')

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader back={ROUTES.ALBUMS} title={<span className="sr-only">{album.title}</span>} className="-mb-4" />

            <section data-field style={field} className="overflow-hidden rounded-xl p-4 md:flex md:items-end md:gap-7 md:p-6">
                <Cover
                    src={album.coverUrl}
                    alt={album.title}
                    seed={album.coverSeed}
                    sizes="224px"
                    className="aspect-square w-[58%] rounded-lg md:w-60 md:shrink-0"
                    iconClassName="h-12 w-12"
                />
                <div className="mt-4 min-w-0 flex-1 md:mt-0">
                    <StretchTitle as="h1" text={album.title} max={isWide ? 92 : 72} />
                    {album.artists.length > 0 ? (
                        <p className="mt-2 text-[15px] text-gray-300">
                            {album.artists.map((artist, index) => (
                                <React.Fragment key={artist.key}>
                                    {index > 0 ? ', ' : null}
                                    {artist.profileId ? (
                                        <Link to={ROUTES.ARTIST(artist.profileId)} className="font-semibold text-white hover:underline">
                                            {artist.name}
                                        </Link>
                                    ) : (
                                        artist.name
                                    )}
                                </React.Fragment>
                            ))}
                        </p>
                    ) : null}
                    <p className="mt-1 text-[15px] text-gray-300">{meta}</p>
                </div>
            </section>

            <div className="flex gap-2">
                <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={() => playAll(false)}>
                    <Play className="h-4 w-4 fill-current" />
                    Reproducir
                </button>
                <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={() => playAll(true)}>
                    <Shuffle className="h-4 w-4" />
                    Aleatorio
                </button>
            </div>

            <div className="stagger -mx-1.5 space-y-0.5">
                {album.songs.map((song, index) => (
                    <SongCard key={song.id} song={song} index={index} onPlay={() => setQueue(album.songs, index)} onEdit={() => setEditingSong(song)} />
                ))}
            </div>

            {editingSong ? <EditSongForm song={editingSong} onClose={() => setEditingSong(null)} /> : null}
        </div>
    )
}

export default AlbumDetailPage

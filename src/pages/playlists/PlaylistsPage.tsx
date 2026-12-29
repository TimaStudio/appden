import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ListMusic, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { MusicTabs } from '@components/music/MusicTabs'
import { PlaylistCover } from '@components/playlists/PlaylistCover'
import { PlaylistForm } from '@components/playlists/PlaylistForm'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { ListSkeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { pluralize } from '@features/music/utils/library'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { ROUTES } from '@lib/constants'
import { playlistsService } from '@services/playlists.service'

const PlaylistsPage: React.FC = () => {
    const navigate = useNavigate()
    const { groupId, hasGroup } = useActiveGroup()
    const [showForm, setShowForm] = useState(false)
    const { data: songs } = useGroupSongs()
    const covers = useMemo(() => new Map((songs ?? []).map((song) => [song.id, { id: song.id, cover_url: song.cover_url }])), [songs])

    const { data: playlists, isLoading, error, refetch } = useQuery({
        queryKey: ['playlists', groupId],
        queryFn: () => playlistsService.getPlaylists(groupId!),
        enabled: !!groupId,
    })

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader
                title="Música"
                actions={
                    <button type="button" onClick={() => setShowForm(true)} className="btn-primary !px-4" disabled={!hasGroup}>
                        <Plus className="h-4 w-4" />
                        Nueva playlist
                    </button>
                }
            />
            <MusicTabs active="playlists" />

            {!hasGroup ? (
                <EmptyState icon={<ListMusic className="h-6 w-6" />} title="Hace falta un grupo" description="Elige un grupo arriba para ver sus playlists." />
            ) : isLoading ? (
                <ListSkeleton count={4} />
            ) : error && !playlists ? (
                <ErrorNotice title="No pudimos cargar las playlists" error={error} onRetry={() => void refetch()} />
            ) : !playlists || playlists.length === 0 ? (
                <EmptyState
                    icon={<ListMusic className="h-6 w-6" />}
                    title="Aún no hay playlists"
                    description="Junta canciones del grupo para el coche, el ensayo o la cena."
                    action={
                        <button type="button" onClick={() => setShowForm(true)} className="btn-primary">
                            <Plus className="h-4 w-4" />
                            Crear la primera
                        </button>
                    }
                />
            ) : (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
                    {playlists.map((playlist) => {
                        // Songs deleted from the library stay listed in the playlist: they do not count.
                        const alive = (playlist.song_ids ?? playlist.preview_song_ids ?? []).flatMap((id) => covers.get(id) ?? [])
                        return (
                        <li key={playlist.id} className="min-w-0">
                            <Link to={ROUTES.PLAYLIST(playlist.id)} className="block rounded-lg">
                                <PlaylistCover covers={alive.slice(0, 4)} seed={playlist.id} className="aspect-square w-full rounded-lg" />
                                <span className="mt-2 block truncate text-base font-semibold text-white">{playlist.name}</span>
                                <span className="block truncate text-sm text-gray-400">
                                    {pluralize(songs && playlist.song_ids ? alive.length : playlist.song_count ?? 0, 'canción', 'canciones')}
                                    {playlist.creator?.display_name ? `, de ${playlist.creator.display_name}` : ''}
                                </span>
                            </Link>
                        </li>
                        )
                    })}
                </ul>
            )}

            {showForm ? <PlaylistForm onClose={() => setShowForm(false)} onSaved={(playlist) => navigate(ROUTES.PLAYLIST(playlist.id))} /> : null}
        </div>
    )
}

export default PlaylistsPage

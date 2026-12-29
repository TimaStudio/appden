import React, { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ListMusic, MoreHorizontal, Pencil, Play, Plus, Shuffle, Trash2 } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { SongCard } from '@components/music/SongCard'
import { PlaylistCover } from '@components/playlists/PlaylistCover'
import { PlaylistForm } from '@components/playlists/PlaylistForm'
import { ActionSheet } from '@components/ui/ActionSheet'
import { ConfirmDialog } from '@components/ui/ConfirmDialog'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { ListSkeleton, Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { ShowMore, usePagedList } from '@components/ui/Pagination'
import { useToast } from '@components/ui/Toast'
import { SongPicker } from '@features/chronicles/components/SongPicker'
import { formatTotalDuration, pluralize } from '@features/music/utils/library'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { ROUTES } from '@lib/constants'
import { errorText } from '@lib/utils'
import { playlistsService } from '@services/playlists.service'

const PlaylistDetailPage: React.FC = () => {
    const { playlistId } = useParams<{ playlistId: string }>()
    const navigate = useNavigate()
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const toast = useToast()
    const queryClient = useQueryClient()
    const setQueue = usePlayerStore((state) => state.setQueue)
    const isShuffle = useAdvancedPlayerStore((state) => state.isShuffle)
    const toggleShuffle = useAdvancedPlayerStore((state) => state.toggleShuffle)
    const [dialog, setDialog] = useState<'menu' | 'edit' | 'delete' | 'songs' | null>(null)

    const { data: playlist, isLoading, error, refetch } = useQuery({
        queryKey: ['playlist', playlistId, userId],
        queryFn: () => playlistsService.getPlaylist(playlistId!, userId!),
        enabled: !!playlistId && !!userId,
    })

    /** Entries whose song still exists. */
    const entries = useMemo(() => (playlist?.songs ?? []).filter((entry) => !!entry.song), [playlist])
    const songs = useMemo(() => entries.flatMap((entry) => entry.song ?? []), [entries])
    const list = usePagedList(songs, playlistId)

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['playlist', playlistId] })
        void queryClient.invalidateQueries({ queryKey: ['playlists', groupId] })
        void queryClient.invalidateQueries({ queryKey: ['playlist-ids-with-song'] })
    }

    const remove = useMutation({
        mutationFn: () => playlistsService.deletePlaylist(playlistId!),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['playlists', groupId] })
            toast.success('Playlist borrada')
            navigate(ROUTES.PLAYLISTS, { replace: true })
        },
        onError: (err) => toast.error('No se pudo borrar la playlist', errorText(err)),
    })

    const saveSongs = useMutation({
        mutationFn: async (ids: string[]) => {
            const before = songs.map((song) => song.id)
            // One by one: each song takes the position after the previous one.
            for (const id of ids.filter((item) => !before.includes(item))) await playlistsService.addSong(playlistId!, id, userId!)
            for (const id of before.filter((item) => !ids.includes(item))) await playlistsService.removeSong(playlistId!, id)
        },
        onSuccess: () => toast.success('Playlist actualizada'),
        onError: (err) => toast.error('No se pudieron guardar todas las canciones', errorText(err)),
        onSettled: refresh,
    })

    const removeSong = useMutation({
        mutationFn: (songId: string) => playlistsService.removeSong(playlistId!, songId),
        onSuccess: () => toast.success('Canción quitada de la playlist'),
        onError: (err) => toast.error('No se pudo quitar la canción', errorText(err)),
        onSettled: refresh,
    })

    const move = useMutation({
        mutationFn: ({ from, to }: { from: number; to: number }) => {
            const next = [...entries]
            next.splice(to, 0, ...next.splice(from, 1))
            return playlistsService.reorderSongs(next.map((entry, position) => ({ id: entry.id, position })))
        },
        onError: (err) => toast.error('No se pudo cambiar el orden', errorText(err)),
        onSettled: refresh,
    })

    if (isLoading) {
        return (
            <div className="page-shell" role="status" aria-label="Cargando la playlist">
                <Skeleton className="h-40 w-40 rounded-lg" />
                <Skeleton className="h-9 w-2/3" />
                <ListSkeleton count={5} />
            </div>
        )
    }
    if (error || !playlist) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.PLAYLISTS} title="Playlist" />
                <ErrorNotice title="No pudimos abrir esta playlist" error={error} onRetry={() => void refetch()} />
            </div>
        )
    }

    const isOwner = playlist.created_by === userId
    const play = (shuffled: boolean) => {
        if (shuffled !== isShuffle) toggleShuffle()
        setQueue(songs, shuffled ? Math.floor(Math.random() * songs.length) : 0)
    }
    const totalSeconds = songs.reduce((sum, song) => sum + (song.duration_seconds ?? 0), 0)

    return (
        <div className="page-shell animate-fade-in">
            <div>
                <PageHeader
                    back={ROUTES.PLAYLISTS}
                    title={playlist.name}
                    description={playlist.description?.trim() || undefined}
                    actions={
                        isOwner ? (
                            <button type="button" onClick={() => setDialog('menu')} className="icon-btn text-white" aria-label="Opciones de la playlist">
                                <MoreHorizontal className="h-6 w-6" />
                            </button>
                        ) : undefined
                    }
                />
                <div className="mt-4 flex items-end gap-4">
                    <PlaylistCover covers={songs} seed={playlist.id} className="h-36 w-36 rounded-lg sm:h-48 sm:w-48" />
                    <p className="min-w-0 pb-1 text-[15px] leading-relaxed text-gray-400">
                        {pluralize(songs.length, 'canción', 'canciones')}
                        {totalSeconds > 0 ? `, ${formatTotalDuration(totalSeconds)}` : ''}
                        <br />
                        De {isOwner ? 'ti' : playlist.creator?.display_name ?? 'alguien del grupo'}
                    </p>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                    {songs.length > 0 ? (
                        <>
                            <button type="button" onClick={() => play(false)} className="btn-primary flex-1 sm:flex-none">
                                <Play className="h-4 w-4 fill-current" />
                                Reproducir
                            </button>
                            <button type="button" onClick={() => play(true)} className="btn-secondary flex-1 sm:flex-none">
                                <Shuffle className="h-4 w-4" />
                                Aleatorio
                            </button>
                        </>
                    ) : null}
                    {isOwner && songs.length > 0 ? (
                        <button type="button" onClick={() => setDialog('songs')} disabled={saveSongs.isPending} className="btn-ghost">
                            <Plus className="h-4 w-4" />
                            {saveSongs.isPending ? 'Guardando…' : 'Añadir canciones'}
                        </button>
                    ) : null}
                </div>
            </div>

            {songs.length === 0 ? (
                <EmptyState
                    icon={<ListMusic className="h-6 w-6" />}
                    title="Esta playlist está vacía"
                    description={isOwner ? 'Elige canciones del grupo para empezar.' : 'Todavía no tiene canciones.'}
                    action={
                        isOwner ? (
                            <button type="button" onClick={() => setDialog('songs')} disabled={saveSongs.isPending} className="btn-primary">
                                <Plus className="h-4 w-4" />
                                {saveSongs.isPending ? 'Guardando…' : 'Añadir canciones'}
                            </button>
                        ) : undefined
                    }
                />
            ) : (
                <section className="space-y-3">
                    <div className="-mx-1.5 space-y-0.5">
                        {list.visible.map((song, index) => {
                            const position = index
                            return (
                                <SongCard
                                    key={song.id}
                                    song={song}
                                    onPlay={() => setQueue(songs, position)}
                                    extraActions={
                                        isOwner
                                            ? [
                                                  { label: 'Subir un puesto', icon: ArrowUp, hidden: position === 0, onSelect: () => move.mutate({ from: position, to: position - 1 }) },
                                                  { label: 'Bajar un puesto', icon: ArrowDown, hidden: position === songs.length - 1, onSelect: () => move.mutate({ from: position, to: position + 1 }) },
                                                  { label: 'Quitar de la playlist', icon: Trash2, tone: 'danger' as const, onSelect: () => removeSong.mutate(song.id) },
                                              ]
                                            : undefined
                                    }
                                />
                            )
                        })}
                    </div>
                    <ShowMore list={list} />
                </section>
            )}

            {dialog === 'songs' ? <SongPicker title="Canciones de la playlist" selected={songs.map((song) => song.id)} onClose={() => setDialog(null)} onSave={(ids) => saveSongs.mutate(ids)} /> : null}
            {dialog === 'edit' ? <PlaylistForm existing={playlist} onClose={() => setDialog(null)} /> : null}
            <ActionSheet
                open={dialog === 'menu'}
                onClose={() => setDialog(null)}
                title={playlist.name}
                items={[
                    { label: 'Editar nombre y descripción', icon: Pencil, onSelect: () => setDialog('edit') },
                    { label: 'Borrar la playlist', icon: Trash2, tone: 'danger', onSelect: () => setDialog('delete') },
                ]}
            />
            <ConfirmDialog
                isOpen={dialog === 'delete'}
                title="¿Borrar la playlist?"
                description={`Se borrará «${playlist.name}». Las canciones siguen en el grupo.`}
                confirmLabel="Borrar playlist"
                isLoading={remove.isPending}
                onConfirm={() => remove.mutate()}
                onCancel={() => setDialog(null)}
            />
        </div>
    )
}

export default PlaylistDetailPage

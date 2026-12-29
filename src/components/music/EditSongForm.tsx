import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArtistPicker } from '@components/music/ArtistPicker'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { getSongArtistCreditDrafts } from '@features/music/utils/artistCredits'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { groupsService } from '@services/groups.service'
import { songsService } from '@services/songs.service'
import type { Song } from '@/types'

export const EditSongForm: React.FC<{ song: Song; onClose: () => void }> = ({ song, onClose }) => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { success, error: toastError } = useToast()
    const queryClient = useQueryClient()
    const targetGroupId = groupId ?? song.group_id
    const [title, setTitle] = useState(song.title)
    const [album, setAlbum] = useState(song.album_name ?? '')
    const [artists, setArtists] = useState(() => getSongArtistCreditDrafts(song).filter((credit) => credit.artist_name?.trim() || credit.profile_id))

    const { data: members = [] } = useQuery({
        queryKey: ['group-members', targetGroupId],
        queryFn: () => groupsService.getGroupMembers(targetGroupId),
        enabled: !!targetGroupId,
    })

    const save = useMutation({
        mutationFn: () => songsService.updateSong(song.id, userId!, { title: title.trim(), artist_credits: artists, album_name: album.trim() }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['songs', targetGroupId] })
            void queryClient.invalidateQueries({ queryKey: ['song', song.id] })
            success('Canción guardada')
            onClose()
        },
        onError: (error) => toastError('No se pudo guardar', error instanceof Error ? error.message : undefined),
    })
    const canSave = !!userId && !!title.trim() && artists.length > 0 && !save.isPending

    return (
        <Modal
            open
            onClose={onClose}
            title="Editar canción"
            size="sm"
            footer={
                <button type="submit" form="edit-song" disabled={!canSave} className="btn-primary w-full !min-h-[3rem]">
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </button>
            }
        >
            <form
                id="edit-song"
                className="space-y-6"
                onSubmit={(event) => {
                    event.preventDefault()
                    if (canSave) save.mutate()
                }}
            >
                <div>
                    <label className="label" htmlFor="edit-title">
                        Título
                    </label>
                    <input id="edit-title" className="input" value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} />
                    {!title.trim() ? <p className="mt-1.5 text-sm text-red-300">Ponle un título.</p> : null}
                </div>
                <div>
                    <ArtistPicker members={members} value={artists} onChange={setArtists} disabled={save.isPending} />
                    {artists.length === 0 ? <p className="mt-2 text-sm text-red-300">Elige al menos un artista.</p> : null}
                </div>
                <div>
                    <label className="label" htmlFor="edit-album">
                        Álbum (opcional)
                    </label>
                    <input id="edit-album" className="input" value={album} maxLength={100} onChange={(event) => setAlbum(event.target.value)} />
                </div>
            </form>
        </Modal>
    )
}

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ImagePlus, Loader2, Music, Plus, RotateCcw, X } from 'lucide-react'
import { ArtistPicker } from '@components/music/ArtistPicker'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import type { SongArtistCreditDraft } from '@features/music/utils/artistCredits'
import { normalizeName, pluralize } from '@features/music/utils/library'
import { titleFromFile } from '@features/music/utils/titleFromFile'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { cn, formatBytes } from '@lib/utils'
import { validateAudioFile, validateImageFile } from '@lib/validators'
import { groupsService } from '@services/groups.service'
import { songsService } from '@services/songs.service'

const MAX_FILES = 20
const TITLE_MAX = 100

interface Track {
    id: string
    file: File
    title: string
    state: 'ready' | 'uploading' | 'done' | 'failed'
    error?: string
}

/** Uploads one song or a whole folder: the titles come from the files, the rest is shared by all. */
export const SongUploadForm: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { success, error: toastError } = useToast()
    const queryClient = useQueryClient()
    const { data: library } = useGroupSongs()
    const audioInput = useRef<HTMLInputElement>(null)
    const coverInput = useRef<HTMLInputElement>(null)

    const [tracks, setTracks] = useState<Track[]>([])
    const [rejected, setRejected] = useState<string[]>([])
    const [picked, setPicked] = useState<SongArtistCreditDraft[] | null>(null)
    const [album, setAlbum] = useState('')
    const [cover, setCover] = useState<File | null>(null)
    const [isUploading, setIsUploading] = useState(false)

    const { data: members = [] } = useQuery({
        queryKey: ['group-members', groupId],
        queryFn: () => groupsService.getGroupMembers(groupId!),
        enabled: !!groupId,
    })

    // Until somebody touches the artists, the song is by whoever uploads it.
    const me = members.find((member) => member.user_id === userId)
    const artists = useMemo<SongArtistCreditDraft[]>(
        () => picked ?? (me ? [{ source: 'profile', profile_id: me.user_id, artist_name: me.profile?.display_name ?? '' }] : []),
        [picked, me]
    )
    const taken = useMemo(() => new Set((library ?? []).map((song) => normalizeName(song.title))), [library])
    const albums = useMemo(() => Array.from(new Set((library ?? []).flatMap((song) => song.album_name ?? []))).sort((a, b) => a.localeCompare(b, 'es')), [library])

    const coverUrl = useMemo(() => (cover ? URL.createObjectURL(cover) : null), [cover])
    useEffect(() => () => void (coverUrl && URL.revokeObjectURL(coverUrl)), [coverUrl])

    const addFiles = (files: File[]) => {
        const problems: string[] = []
        const fresh: Track[] = []
        for (const file of files) {
            const problem = validateAudioFile(file)
            if (problem) problems.push(`${file.name}: ${problem}`)
            else if (tracks.some((track) => track.file.name === file.name && track.file.size === file.size)) continue
            else if (tracks.length + fresh.length >= MAX_FILES) {
                problems.push(`Se suben ${MAX_FILES} como mucho de una vez.`)
                break
            } else fresh.push({ id: crypto.randomUUID(), file, title: titleFromFile(file.name).slice(0, TITLE_MAX), state: 'ready' })
        }
        setRejected(problems)
        setTracks((current) => [...current, ...fresh])
    }

    const patch = (id: string, change: Partial<Track>) => setTracks((current) => current.map((track) => (track.id === id ? { ...track, ...change } : track)))

    const pending = tracks.filter((track) => track.state !== 'done')
    const canUpload = !isUploading && !!groupId && !!userId && pending.length > 0 && artists.length > 0 && pending.every((track) => track.title.trim())

    const upload = async () => {
        if (!canUpload || !userId || !groupId) return
        setIsUploading(true)
        let done = 0
        let failed = 0
        // One at a time: a phone on mobile data does not survive ten uploads at once.
        for (const track of pending) {
            patch(track.id, { state: 'uploading', error: undefined })
            try {
                await songsService.uploadSong(userId, groupId, track.file, cover, { title: track.title.trim(), artist_credits: artists, album_name: album.trim() })
                patch(track.id, { state: 'done' })
                done += 1
            } catch (error) {
                patch(track.id, { state: 'failed', error: error instanceof Error ? error.message : 'No se pudo subir.' })
                failed += 1
            }
        }
        setIsUploading(false)
        if (done > 0) void queryClient.invalidateQueries({ queryKey: ['songs', groupId] })
        if (failed > 0) {
            toastError(failed === 1 ? 'Una canción no se ha subido' : `${failed} canciones no se han subido`, 'Siguen en la lista para que lo intentes otra vez.')
            return
        }
        success(done === 1 ? 'Canción subida' : `${done} canciones subidas`, 'Ya las puede escuchar todo el grupo.')
        onClose()
    }

    const doneCount = tracks.length - pending.length

    return (
        <Modal
            open
            onClose={() => {
                if (!isUploading) onClose()
            }}
            title="Subir canciones"
            size="sm"
            footer={
                tracks.length > 0 ? (
                    <button type="button" onClick={() => void upload()} disabled={!canUpload} className="btn-primary w-full !min-h-[3rem]">
                        {isUploading ? (
                            <>
                                <Loader2 className="h-5 w-5 animate-spin" />
                                Subiendo {Math.min(doneCount + 1, tracks.length)} de {tracks.length}
                            </>
                        ) : (
                            `Subir ${pluralize(pending.length, 'canción', 'canciones')}`
                        )}
                    </button>
                ) : undefined
            }
        >
            <input
                ref={audioInput}
                type="file"
                multiple
                accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm,.mp4"
                className="hidden"
                onChange={(event) => {
                    addFiles(Array.from(event.target.files ?? []))
                    event.target.value = ''
                }}
            />
            <div className="space-y-6">
                {tracks.length === 0 ? (
                    <button
                        type="button"
                        onClick={() => audioInput.current?.click()}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault()
                            addFiles(Array.from(event.dataTransfer.files))
                        }}
                        className="flex min-h-[13rem] w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/40 px-6 text-center transition-colors duration-150 active:bg-white/[0.06] md:hover:bg-white/[0.04]"
                    >
                        <Music className="h-7 w-7 text-white" />
                        <span className="mt-3 text-lg font-bold text-white">Elegir canciones</span>
                        <span className="mt-1 max-w-[18rem] text-[15px] leading-snug text-gray-400">Puedes marcar varias a la vez. MP3, WAV, M4A o FLAC, hasta 50 MB cada una.</span>
                    </button>
                ) : (
                    <ul className="divide-y divide-white/[0.12] border-y border-white/[0.12]">
                        {tracks.map((track) => (
                            <li key={track.id} className="py-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={track.title}
                                        maxLength={TITLE_MAX}
                                        disabled={isUploading || track.state === 'done'}
                                        aria-label={`Título de ${track.file.name}`}
                                        aria-invalid={!track.title.trim()}
                                        placeholder="Título"
                                        className="input min-w-0 flex-1"
                                        onChange={(event) => patch(track.id, { title: event.target.value })}
                                    />
                                    <span className="grid h-11 w-11 shrink-0 place-items-center">
                                        {track.state === 'uploading' ? (
                                            <Loader2 className="h-5 w-5 animate-spin text-white" aria-label="Subiendo" />
                                        ) : track.state === 'done' ? (
                                            <Check className="h-5 w-5 text-emerald-300" aria-label="Subida" />
                                        ) : (
                                            <button type="button" disabled={isUploading} onClick={() => setTracks((current) => current.filter((item) => item.id !== track.id))} className="icon-btn" aria-label={`Quitar ${track.title || track.file.name}`}>
                                                <X className="h-5 w-5" />
                                            </button>
                                        )}
                                    </span>
                                </div>
                                <p className={cn('mt-1.5 text-sm', track.state === 'failed' ? 'text-red-300' : 'text-gray-400')}>
                                    {track.state === 'failed' ? track.error : !track.title.trim() ? 'Ponle un título' : taken.has(normalizeName(track.title)) && track.state === 'ready' ? 'Ya hay una con este título en el grupo' : formatBytes(track.file.size)}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}

                {tracks.length > 0 && !isUploading && tracks.length < MAX_FILES ? (
                    <button type="button" onClick={() => audioInput.current?.click()} className="btn-ghost !mt-2 -ml-3">
                        <Plus className="h-4 w-4" />
                        Añadir más
                    </button>
                ) : null}

                {rejected.length > 0 ? (
                    <ul className="space-y-1 text-sm text-red-300" role="alert">
                        {rejected.map((problem) => (
                            <li key={problem}>{problem}</li>
                        ))}
                    </ul>
                ) : null}

                {tracks.length > 0 ? (
                    <>
                        <div>
                            <ArtistPicker members={members} value={artists} onChange={setPicked} disabled={isUploading} />
                            {artists.length === 0 && members.length > 0 ? <p className="mt-2 text-sm text-red-300">Elige al menos un artista.</p> : null}
                        </div>

                        <div>
                            <label className="label" htmlFor="upload-album">
                                Álbum (opcional)
                            </label>
                            <input id="upload-album" list="upload-albums" className="input" value={album} maxLength={100} disabled={isUploading} onChange={(event) => setAlbum(event.target.value)} />
                            <datalist id="upload-albums">
                                {albums.map((name) => (
                                    <option key={name} value={name} />
                                ))}
                            </datalist>
                        </div>

                        <div>
                            <p className="label">Portada (opcional)</p>
                            <input
                                ref={coverInput}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(event) => {
                                    const file = event.target.files?.[0]
                                    event.target.value = ''
                                    if (!file) return
                                    const problem = validateImageFile(file)
                                    setRejected(problem ? [problem] : [])
                                    if (!problem) setCover(file)
                                }}
                            />
                            <div className="flex items-center gap-3">
                                <button type="button" disabled={isUploading} onClick={() => coverInput.current?.click()} className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-white/40" aria-label={cover ? 'Cambiar la portada' : 'Elegir una portada'}>
                                    {coverUrl ? <img src={coverUrl} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-gray-300" />}
                                </button>
                                {cover ? (
                                    <button type="button" disabled={isUploading} onClick={() => setCover(null)} className="btn-ghost">
                                        <RotateCcw className="h-4 w-4" />
                                        Quitar portada
                                    </button>
                                ) : (
                                    <p className="text-[15px] leading-snug text-gray-400">Sin portada, The Appden dibuja una distinta para cada canción.</p>
                                )}
                            </div>
                        </div>
                    </>
                ) : null}
            </div>
        </Modal>
    )
}

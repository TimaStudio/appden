import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Music2, X } from 'lucide-react'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { SongPicker } from '@features/chronicles/components/SongPicker'
import { useChronicleAction } from '@features/chronicles/hooks'
import { PHOTOS_MAX, TEXT_MAX, type Chronicle, type ChronicleEntry } from '@features/chronicles/types'
import { dayKey } from '@features/group-life/day'
import { useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { useAuth } from '@hooks/useAuth'
import { errorText } from '@lib/utils'
import { chroniclesService } from '@services/chronicles.service'

interface EntryFormProps {
    chronicle: Chronicle
    entry?: ChronicleEntry
    onClose: () => void
}

const MAX_BYTES = 25 * 1024 * 1024

export const EntryForm: React.FC<EntryFormProps> = ({ chronicle, entry, onClose }) => {
    const { userId } = useAuth()
    const toast = useToast()
    const { data: songs } = useGroupSongs()
    const input = useRef<HTMLInputElement | null>(null)
    const today = dayKey()
    const [day, setDay] = useState(entry?.day ?? (today >= chronicle.starts_on && today <= (chronicle.ends_on ?? chronicle.starts_on) ? today : chronicle.starts_on))
    const [text, setText] = useState(entry?.text ?? '')
    const [songId, setSongId] = useState<string | null>(entry?.song_id ?? null)
    const [keep, setKeep] = useState(entry?.photos ?? [])
    const [files, setFiles] = useState<File[]>([])
    const [picking, setPicking] = useState(false)
    const [uploaded, setUploaded] = useState(0)
    const [touched, setTouched] = useState(false)
    const total = keep.length + files.length
    const song = songs?.find((item) => item.id === songId)
    const empty = !text.trim() && total === 0

    const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files])
    useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews])

    const save = useChronicleAction<void>(chronicle.id, () => {
        const data = { day, text, songId, keep, files }
        setUploaded(0)
        return entry ? chroniclesService.updateEntry(entry, data, setUploaded) : chroniclesService.addEntry(chronicle, userId!, data, setUploaded)
    })

    const addFiles = (list: FileList | null) => {
        const images = Array.from(list ?? []).filter((file) => file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name))
        const small = images.filter((file) => file.size <= MAX_BYTES)
        if (small.length < images.length) toast.error('Alguna foto pesa más de 25 MB y no se ha añadido')
        const room = PHOTOS_MAX - total
        if (small.length > room) toast.error(`Caben ${PHOTOS_MAX} fotos por entrada`, 'Las demás pueden ir en otra entrada.')
        setFiles((current) => [...current, ...small.slice(0, Math.max(0, room))])
        if (input.current) input.current.value = ''
    }

    const submit = () => {
        setTouched(true)
        if (empty || !day || save.isPending) return
        save.mutate(undefined, {
            onSuccess: () => {
                toast.success(entry ? 'Cambios guardados' : 'Tu parte ya está en la crónica')
                onClose()
            },
            onError: (error) => toast.error('No se pudo guardar', errorText(error)),
        })
    }

    return (
        <>
            <Modal
                open
                onClose={() => !save.isPending && onClose()}
                title={entry ? 'Editar tu parte' : 'Cuenta tu parte'}
                size="lg"
                footer={
                    <button type="button" onClick={submit} disabled={save.isPending} className="btn-primary w-full !min-h-[3rem]">
                        {save.isPending ? (files.length > 0 && uploaded < files.length ? `Subiendo foto ${uploaded + 1} de ${files.length}…` : 'Guardando…') : entry ? 'Guardar' : 'Publicar'}
                    </button>
                }
            >
                <div className="space-y-5">
                    <div>
                        <label className="label" htmlFor="entry-day">
                            Qué día
                        </label>
                        <input id="entry-day" type="date" className="input" value={day} onChange={(event) => setDay(event.target.value)} />
                        {touched && !day ? <p className="field-error">Elige el día.</p> : null}
                    </div>
                    <div>
                        <label className="label" htmlFor="entry-text">
                            Qué pasó
                        </label>
                        <textarea
                            id="entry-text"
                            className="input min-h-[10rem] resize-y leading-relaxed"
                            value={text}
                            maxLength={TEXT_MAX}
                            placeholder="Llegamos de noche y la llave no estaba donde dijo Iván."
                            onChange={(event) => setText(event.target.value)}
                        />
                        {touched && empty ? <p className="field-error">Escribe algo o añade una foto.</p> : null}
                    </div>

                    <div>
                        <p className="label">
                            Fotos <span className="font-normal text-gray-500">({total} de {PHOTOS_MAX})</span>
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                            {keep.map((photo) => (
                                <Thumb key={photo.path} src={entry?.photo_urls?.[entry.photos.findIndex((item) => item.path === photo.path)] ?? ''} onRemove={() => setKeep((current) => current.filter((item) => item.path !== photo.path))} />
                            ))}
                            {previews.map((url, index) => (
                                <Thumb key={url} src={url} onRemove={() => setFiles((current) => current.filter((_, position) => position !== index))} />
                            ))}
                            {total < PHOTOS_MAX ? (
                                <button type="button" onClick={() => input.current?.click()} className="grid aspect-square place-items-center rounded-lg border border-dashed border-white/30 text-gray-300 active:bg-white/[0.08]" aria-label="Añadir fotos">
                                    <ImagePlus className="h-6 w-6" />
                                </button>
                            ) : null}
                        </div>
                        <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => addFiles(event.target.files)} />
                    </div>

                    <div>
                        <p className="label">
                            Lo que sonaba <span className="font-normal text-gray-500">(opcional)</span>
                        </p>
                        <button type="button" onClick={() => setPicking(true)} className="btn-secondary w-full !justify-start">
                            <Music2 className="h-4 w-4 shrink-0" />
                            <span className="truncate">{song ? `${song.title}, ${song.artist_name}` : 'Elegir una canción del grupo'}</span>
                        </button>
                    </div>
                </div>
            </Modal>
            {picking ? <SongPicker title="Lo que sonaba" single selected={songId ? [songId] : []} onClose={() => setPicking(false)} onSave={([id]) => setSongId(id ?? null)} /> : null}
        </>
    )
}

const Thumb: React.FC<{ src: string; onRemove: () => void }> = ({ src, onRemove }) => (
    <div className="relative aspect-square overflow-hidden rounded-lg bg-white/[0.08]">
        <img src={src} alt="" className="h-full w-full object-cover" />
        <button type="button" onClick={onRemove} className="absolute right-0 top-0 grid h-11 w-11 place-items-start justify-items-end p-1.5" aria-label="Quitar foto">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0e0e0e] text-[#f6f6f2]">
                <X className="h-3.5 w-3.5" />
            </span>
        </button>
    </div>
)

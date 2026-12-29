import React, { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Cover } from '@components/music/Cover'
import { Modal } from '@components/ui/Modal'
import { ListSkeleton } from '@components/ui/LoadingSkeleton'
import { useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { cn } from '@lib/utils'

interface SongPickerProps {
    title: string
    selected: string[]
    /** One song only: closes as soon as it is chosen. */
    single?: boolean
    max?: number
    onClose: () => void
    onSave: (songIds: string[]) => void
}

const plain = (text: string) =>
    text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

export const SongPicker: React.FC<SongPickerProps> = ({ title, selected, single = false, max = Infinity, onClose, onSave }) => {
    const { data: songs, isLoading } = useGroupSongs()
    const [picked, setPicked] = useState(selected)
    const [search, setSearch] = useState('')
    const visible = useMemo(() => {
        const needle = plain(search.trim())
        return (songs ?? []).filter((song) => !needle || plain(`${song.title} ${song.artist_name}`).includes(needle))
    }, [songs, search])

    const toggle = (id: string) => {
        if (single) {
            onSave(picked.includes(id) ? [] : [id])
            onClose()
            return
        }
        setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : current.length < max ? [...current, id] : current))
    }

    return (
        <Modal
            open
            onClose={onClose}
            title={title}
            description={!single && picked.length >= max ? `Has llegado al máximo de ${max} canciones.` : undefined}
            footer={
                single ? undefined : (
                    <button
                        type="button"
                        className="btn-primary w-full !min-h-[3rem]"
                        onClick={() => {
                            onSave(picked)
                            onClose()
                        }}
                    >
                        {picked.length === 0 ? 'Guardar sin canciones' : `Guardar ${picked.length} ${picked.length === 1 ? 'canción' : 'canciones'}`}
                    </button>
                )
            }
        >
            <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <input type="search" className="input !pl-11" placeholder="Buscar canción o artista" aria-label="Buscar canción" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            {isLoading ? <ListSkeleton count={5} /> : null}
            {!isLoading && visible.length === 0 ? (
                <p className="py-6 text-center text-[15px] text-gray-400">{songs?.length ? 'Ninguna canción se llama así.' : 'El grupo aún no tiene canciones.'}</p>
            ) : null}
            <div className="-mx-1.5">
                {visible.map((song) => {
                    const on = picked.includes(song.id)
                    return (
                        <button key={song.id} type="button" aria-pressed={on} onClick={() => toggle(song.id)} className={cn('flex min-h-[3.75rem] w-full items-center gap-3 rounded-xl px-1.5 text-left', on ? 'bg-white/[0.09]' : 'active:bg-white/[0.06] md:hover:bg-white/[0.05]')}>
                            <Cover src={song.cover_url} alt="" seed={song.id} className="h-11 w-11 rounded-lg" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-semibold text-white">{song.title}</span>
                                <span className="block truncate text-sm text-gray-400">{song.artist_name}</span>
                            </span>
                            <span className={cn('mr-1.5 grid h-6 w-6 place-items-center rounded-full border', on ? 'border-white bg-white text-black' : 'border-white/30')}>{on ? <Check className="h-4 w-4" /> : null}</span>
                        </button>
                    )
                })}
            </div>
        </Modal>
    )
}

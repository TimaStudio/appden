import React, { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, ChevronLeft, ChevronRight, Film as FilmIcon, Image as ImageIcon, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2, Wallet } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { Avatar } from '@components/common/Avatar'
import { Cover } from '@components/music/Cover'
import { ActionSheet } from '@components/ui/ActionSheet'
import { ConfirmDialog } from '@components/ui/ConfirmDialog'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { Modal } from '@components/ui/Modal'
import { SectionHeader } from '@components/ui/PageHeader'
import { useToast } from '@components/ui/Toast'
import { ChronicleCover } from '@features/chronicles/components/ChronicleCover'
import { ChronicleForm } from '@features/chronicles/components/ChronicleForm'
import { EntryForm } from '@features/chronicles/components/EntryForm'
import { Film } from '@features/chronicles/components/Film'
import { PhotoMosaic } from '@features/chronicles/components/PhotoMosaic'
import { SongPicker } from '@features/chronicles/components/SongPicker'
import { dateRange, longDay } from '@features/chronicles/dates'
import { useChronicle, useChronicleAction } from '@features/chronicles/hooks'
import { KIND_LABELS, SONGS_MAX, type Chronicle, type ChronicleEntry } from '@features/chronicles/types'
import { groupExpenses } from '@features/debts/expenses'
import { useGroupMembers, useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { ROUTES } from '@lib/constants'
import { errorText, formatMoney } from '@lib/utils'
import { chroniclesService } from '@services/chronicles.service'
import { debtsService } from '@services/debts.service'
import type { Song } from '@/types'

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('es') + text.slice(1)

const ChronicleDetailPage: React.FC = () => {
    const { chronicleId } = useParams<{ chronicleId: string }>()
    const { data, isLoading, error, refetch } = useChronicle(chronicleId)

    if (isLoading) {
        return (
            <div className="page-shell" role="status" aria-label="Cargando la crónica">
                <Skeleton className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/9]" />
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-40 w-full rounded-xl" />
            </div>
        )
    }
    if (error || !data) {
        return (
            <div className="page-shell">
                <ErrorNotice title="No pudimos abrir esta crónica" error={error} onRetry={() => void refetch()} />
                <Link to={ROUTES.CHRONICLES} className="btn-secondary self-start">
                    Ver todas las crónicas
                </Link>
            </div>
        )
    }
    return <Story chronicle={data.chronicle} entries={data.entries} />
}

const Story: React.FC<{ chronicle: Chronicle; entries: ChronicleEntry[] }> = ({ chronicle, entries }) => {
    const navigate = useNavigate()
    const toast = useToast()
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { data: songs } = useGroupSongs()
    const { data: members } = useGroupMembers(chronicle.group_id)
    const setQueue = usePlayerStore((state) => state.setQueue)
    const [dialog, setDialog] = useState<'edit' | 'write' | 'songs' | 'menu' | 'delete' | null>(null)
    const [editing, setEditing] = useState<ChronicleEntry | null>(null)
    const [removing, setRemoving] = useState<ChronicleEntry | null>(null)
    const [viewing, setViewing] = useState<{ entry: ChronicleEntry; index: number } | null>(null)
    const [film, setFilm] = useState(false)

    const mine = chronicle.created_by === userId
    const role = members?.find((member) => member.user_id === userId)?.role
    const canDelete = mine || role === 'owner' || role === 'admin'
    const sameGroup = groupId === chronicle.group_id

    const bySong = useMemo(() => new Map((songs ?? []).map((song) => [song.id, song])), [songs])
    // The soundtrack is the list somebody chose plus the songs named in the entries.
    const soundtrack = useMemo(() => {
        const ids = new Set([...chronicle.song_ids, ...entries.flatMap((entry) => entry.song_id ?? [])])
        return Array.from(ids).flatMap((id) => bySong.get(id) ?? [])
    }, [chronicle.song_ids, entries, bySong])
    const days = useMemo(() => {
        const groups = new Map<string, ChronicleEntry[]>()
        for (const entry of entries) groups.set(entry.day, [...(groups.get(entry.day) ?? []), entry])
        return Array.from(groups)
    }, [entries])

    const saveSongs = useChronicleAction<string[]>(chronicle.id, (ids) => chroniclesService.setSongs(chronicle.id, ids))
    const setCover = useChronicleAction<string>(chronicle.id, (path) => chroniclesService.setCover(chronicle.id, path))
    const removeEntry = useChronicleAction<ChronicleEntry>(chronicle.id, (entry) => chroniclesService.deleteEntry(entry))
    const removeAll = useChronicleAction<void>(undefined, () => chroniclesService.remove(chronicle, entries))

    const watch = () => {
        if (soundtrack.length > 0) setQueue(soundtrack, 0)
        setFilm(true)
    }

    return (
        <div className="page-shell animate-fade-in">
            <div>
                <div className="mb-2 flex items-center justify-between">
                    <Link to={ROUTES.CHRONICLES} className="-ml-2 inline-flex min-h-[2.75rem] items-center gap-0.5 rounded-lg pl-1 pr-3 text-sm font-medium text-gray-300 active:bg-white/5">
                        <ChevronLeft className="h-5 w-5" />
                        Crónicas
                    </Link>
                    {mine || canDelete ? (
                        <button type="button" onClick={() => setDialog('menu')} className="icon-btn -mr-2 text-white" aria-label="Opciones de la crónica">
                            <MoreHorizontal className="h-6 w-6" />
                        </button>
                    ) : null}
                </div>
                <ChronicleCover as="h1" chronicle={chronicle} className="aspect-[4/5] sm:aspect-[16/9]" titleClassName="text-[clamp(2.75rem,13vw,5.5rem)] p-5" />
                <div className="mt-3 flex items-center gap-3">
                    <p className="min-w-0 flex-1 text-[15px] text-gray-400">
                        {KIND_LABELS[chronicle.kind]}
                        {chronicle.place ? ` en ${chronicle.place}` : ''}, {dateRange(chronicle.starts_on, chronicle.ends_on)}
                    </p>
                    <span className="flex shrink-0 -space-x-1">
                        {(chronicle.authors ?? []).map((author) => (
                            <Avatar key={author.id} src={author.avatar_url} name={author.display_name} size="sm" className="ring-2 ring-background" />
                        ))}
                    </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                    {entries.length > 0 ? (
                        <button type="button" onClick={watch} className="btn-primary flex-1 whitespace-nowrap !min-h-[3.25rem] !px-4 sm:flex-none sm:!px-6">
                            <FilmIcon className="h-5 w-5" />
                            Ver como película
                        </button>
                    ) : null}
                    <button type="button" onClick={() => setDialog('write')} className={`${entries.length > 0 ? 'btn-secondary' : 'btn-primary'} flex-1 whitespace-nowrap !min-h-[3.25rem] !px-4 sm:flex-none`}>
                        <Plus className="h-5 w-5" />
                        Contar mi parte
                    </button>
                </div>
            </div>

            {days.length === 0 ? (
                <EmptyState icon={<BookOpen className="h-6 w-6" />} title="Falta la primera página" description="Escribe lo que recuerdes o sube las fotos. El resto del grupo puede añadir su versión." />
            ) : (
                <div className="space-y-10">
                    {days.map(([day, list]) => (
                        <section key={day} aria-label={longDay(day)}>
                            <h2 className="section-title border-b border-white/[0.14] pb-2">{capital(longDay(day))}</h2>
                            <div className="mt-5 space-y-9">
                                {list.map((entry) => (
                                    <article key={entry.id}>
                                        <header className="mb-2.5 flex items-center gap-2.5">
                                            <Avatar src={entry.author?.avatar_url} name={entry.author?.display_name} size="sm" />
                                            <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{entry.author?.display_name ?? 'Alguien'}</p>
                                            {entry.user_id === userId ? (
                                                <span className="flex">
                                                    <button type="button" onClick={() => setEditing(entry)} className="icon-btn text-gray-400" aria-label="Editar tu parte">
                                                        <Pencil className="h-[18px] w-[18px]" />
                                                    </button>
                                                    <button type="button" onClick={() => setRemoving(entry)} className="icon-btn -mr-2 text-gray-400" aria-label="Borrar tu parte">
                                                        <Trash2 className="h-[18px] w-[18px]" />
                                                    </button>
                                                </span>
                                            ) : null}
                                        </header>
                                        {entry.text ? <p className="max-w-[65ch] whitespace-pre-wrap break-words text-pretty text-[17px] leading-relaxed text-gray-200">{entry.text}</p> : null}
                                        {entry.photos.length > 0 ? (
                                            <div className={entry.text ? 'mt-4' : ''}>
                                                <PhotoMosaic entry={entry} onOpen={(index) => setViewing({ entry, index })} />
                                            </div>
                                        ) : null}
                                        {entry.song_id && bySong.get(entry.song_id) ? <SongLine song={bySong.get(entry.song_id)!} onPlay={() => setQueue([bySong.get(entry.song_id!)!], 0)} /> : null}
                                    </article>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}

            {sameGroup ? (
                <section>
                    <SectionHeader
                        title="Banda sonora"
                        action={
                            <button type="button" onClick={() => setDialog('songs')} className="btn-ghost">
                                {chronicle.song_ids.length > 0 ? 'Cambiar' : 'Añadir canciones'}
                            </button>
                        }
                    />
                    {soundtrack.length > 0 ? (
                        <div className="-mx-1.5">
                            {soundtrack.map((song, index) => (
                                <SongLine key={song.id} song={song} flat onPlay={() => setQueue(soundtrack, index)} />
                            ))}
                        </div>
                    ) : (
                        <p className="text-[15px] text-gray-400">Elige las canciones que sonaban y acompañarán a la película.</p>
                    )}
                </section>
            ) : null}

            {sameGroup ? <Expenses chronicle={chronicle} /> : null}

            {dialog === 'edit' ? <ChronicleForm chronicle={chronicle} onClose={() => setDialog(null)} /> : null}
            {dialog === 'write' ? <EntryForm chronicle={chronicle} onClose={() => setDialog(null)} /> : null}
            {editing ? <EntryForm chronicle={chronicle} entry={editing} onClose={() => setEditing(null)} /> : null}
            {dialog === 'songs' ? (
                <SongPicker
                    title="Banda sonora"
                    selected={chronicle.song_ids.filter((id) => bySong.has(id))}
                    max={SONGS_MAX}
                    onClose={() => setDialog(null)}
                    onSave={(ids) => saveSongs.mutate(ids, { onError: (error) => toast.error('No se pudo guardar la banda sonora', errorText(error)) })}
                />
            ) : null}
            <ActionSheet
                open={dialog === 'menu'}
                onClose={() => setDialog(null)}
                title={chronicle.title}
                items={[
                    // The sheet closes itself first, so the next dialog opens after it.
                    { label: 'Editar título, lugar y fechas', icon: Pencil, hidden: !mine, onSelect: () => setDialog('edit') },
                    { label: 'Borrar la crónica', icon: Trash2, tone: 'danger', hidden: !canDelete, onSelect: () => setDialog('delete') },
                ]}
            />
            <ConfirmDialog
                isOpen={dialog === 'delete'}
                title="¿Borrar la crónica entera?"
                description={`Se borrará «${chronicle.title}» con lo que ha escrito cada uno y sus fotos. No se puede deshacer.`}
                confirmLabel="Borrar todo"
                isLoading={removeAll.isPending}
                onCancel={() => setDialog(null)}
                onConfirm={() =>
                    removeAll.mutate(undefined, {
                        onSuccess: () => navigate(ROUTES.CHRONICLES, { replace: true }),
                        onError: (error) => toast.error('No se pudo borrar', errorText(error)),
                    })
                }
            />
            <ConfirmDialog
                isOpen={!!removing}
                title="¿Borrar tu parte?"
                description="Se borrarán el texto y las fotos de esta entrada. No se puede deshacer."
                confirmLabel="Borrar"
                isLoading={removeEntry.isPending}
                onCancel={() => setRemoving(null)}
                onConfirm={() =>
                    removing &&
                    removeEntry.mutate(removing, {
                        onSuccess: () => setRemoving(null),
                        onError: (error) => toast.error('No se pudo borrar', errorText(error)),
                    })
                }
            />
            {viewing ? (
                <PhotoViewer
                    entry={viewing.entry}
                    index={viewing.index}
                    onIndex={(index) => setViewing({ ...viewing, index })}
                    onClose={() => setViewing(null)}
                    isCover={(path) => path === chronicle.cover_path}
                    onCover={(path) =>
                        setCover.mutate(path, {
                            onSuccess: () => toast.success('Es la portada nueva'),
                            onError: (error) => toast.error('No se pudo cambiar la portada', errorText(error)),
                        })
                    }
                />
            ) : null}
            {film ? <Film chronicle={chronicle} entries={entries} onClose={() => setFilm(false)} /> : null}
        </div>
    )
}

const SongLine: React.FC<{ song: Song; onPlay: () => void; flat?: boolean }> = ({ song, onPlay, flat = false }) => {
    const playing = useAdvancedPlayerStore((state) => state.isPlaying && state.currentSong?.id === song.id)
    const pause = useAdvancedPlayerStore((state) => state.pause)
    return (
        <button
            type="button"
            onClick={playing ? pause : onPlay}
            className={`flex min-h-[3.75rem] w-full items-center gap-3 rounded-xl text-left active:bg-white/[0.08] md:hover:bg-white/[0.07] ${flat ? 'px-1.5' : 'mt-3 bg-white/[0.05] p-2'}`}
            aria-label={`${playing ? 'Pausar' : 'Reproducir'} ${song.title}`}
        >
            <Cover src={song.cover_url} alt="" seed={song.id} className="h-11 w-11 rounded-lg" />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-white">{song.title}</span>
                <span className="block truncate text-sm text-gray-400">{song.artist_name}</span>
            </span>
            {playing ? <Pause className="mr-2 h-5 w-5 shrink-0 fill-current text-brand-500" /> : <Play className="mr-2 h-5 w-5 shrink-0 fill-current text-white" />}
        </button>
    )
}

/** What the trip cost, taken from Cuentas. */
const Expenses: React.FC<{ chronicle: Chronicle }> = ({ chronicle }) => {
    const { data: debts } = useQuery({
        queryKey: ['debts', chronicle.group_id],
        queryFn: () => debtsService.getDebts(chronicle.group_id),
    })
    const expenses = useMemo(() => groupExpenses((debts ?? []).filter((debt) => debt.chronicle_id === chronicle.id)), [debts, chronicle.id])
    const totals = useMemo(() => {
        const byCurrency = new Map<string, number>()
        for (const expense of expenses) byCurrency.set(expense.currency, (byCurrency.get(expense.currency) ?? 0) + expense.total)
        return Array.from(byCurrency)
    }, [expenses])
    const add = `${ROUTES.DEBTS}?gasto=1&cronica=${chronicle.id}`

    return (
        <section>
            <SectionHeader
                title="Lo que costó"
                action={
                    <Link to={add} className="btn-ghost">
                        Apuntar gasto
                    </Link>
                }
            />
            {expenses.length === 0 ? (
                <p className="flex items-center gap-2 text-[15px] text-gray-400">
                    <Wallet className="h-4 w-4 shrink-0" />
                    Los gastos que apuntes desde aquí se suman en esta crónica.
                </p>
            ) : (
                <>
                    <p className="font-headline text-4xl font-extrabold text-white">{totals.map(([currency, amount]) => formatMoney(amount, currency)).join(' + ')}</p>
                    <ul className="mt-3">
                        {expenses.map((expense) => (
                            <li key={expense.id} className="border-b border-white/[0.1] last:border-0">
                                <Link to={expense.debts.length === 1 ? ROUTES.DEBT(expense.debts[0].id) : ROUTES.DEBTS} className="flex min-h-[3.25rem] items-center gap-3">
                                    <span className="min-w-0 flex-1 truncate text-[15px] text-white">{expense.concept}</span>
                                    <span className="tabular text-[15px] font-semibold text-white">{formatMoney(expense.total, expense.currency)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    )
}

const PhotoViewer: React.FC<{
    entry: ChronicleEntry
    index: number
    onIndex: (index: number) => void
    onClose: () => void
    isCover: (path: string) => boolean
    onCover: (path: string) => void
}> = ({ entry, index, onIndex, onClose, isCover, onCover }) => {
    const photo = entry.photos[index]
    const url = entry.photo_urls?.[index]
    const count = entry.photos.length
    return (
        <Modal open onClose={onClose} size="lg" title={count > 1 ? `Foto ${index + 1} de ${count}` : 'Foto'}>
            <div className="grid min-h-[12rem] place-items-center overflow-hidden rounded-lg bg-[#0e0e0e]">{url ? <img src={url} alt={`Foto de ${entry.author?.display_name ?? 'la crónica'}`} className="max-h-[62dvh] w-auto max-w-full" /> : <ImageIcon className="h-8 w-8 text-gray-500" />}</div>
            <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={() => onIndex(index - 1)} disabled={index === 0} className="icon-btn text-white disabled:opacity-30" aria-label="Foto anterior">
                    <ChevronLeft className="h-6 w-6" />
                </button>
                <button type="button" onClick={() => photo && onCover(photo.path)} disabled={!photo || isCover(photo.path)} className="btn-secondary flex-1">
                    {photo && isCover(photo.path) ? 'Es la portada' : 'Usar como portada'}
                </button>
                <button type="button" onClick={() => onIndex(index + 1)} disabled={index >= count - 1} className="icon-btn text-white disabled:opacity-30" aria-label="Foto siguiente">
                    <ChevronRight className="h-6 w-6" />
                </button>
            </div>
        </Modal>
    )
}

export default ChronicleDetailPage

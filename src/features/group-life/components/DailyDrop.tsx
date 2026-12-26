import React, { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Clock3, ExternalLink, Flame, Lock, Music, PencilLine, Play, X } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { Avatar } from '@components/common/Avatar'
import { Cover, EqualizerBars } from '@components/music/Cover'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { shiftDay, useTimeLeft } from '@features/group-life/day'
import { useGroupDay, useGroupHistory } from '@features/group-life/hooks'
import { dropStreak, rankDrops, REACTIONS, type RankedDrop } from '@features/group-life/insights'
import { firstNameOf, usePeople } from '@features/group-life/components/usePeople'
import { normalizeName } from '@features/music/utils/library'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { haptic, playUnlock } from '@lib/feedback'
import { cn } from '@lib/utils'
import { NOTE_MAX, TITLE_MAX } from '@services/group-days.service'
import { songsService } from '@services/songs.service'
import type { DailyDrop as Drop, ReactionKind } from '@features/group-life/types'
import type { Song } from '@/types'

const LINK_MAX = 500
const NO_SONGS: Song[] = []

/** The link if it is a real http(s) address; anything else (javascript:, typos) is dropped. */
function safeLink(value: string | null | undefined): string | null {
    if (!value) return null
    try {
        const url = new URL(value.trim())
        return (url.protocol === 'https:' || url.protocol === 'http:') && url.href.length <= LINK_MAX ? url.href : null
    } catch {
        return null
    }
}

/** One song per person and day. You see everybody else's after sharing yours. */
export const DailyDrop: React.FC = () => {
    const { groupId, hasGroup } = useActiveGroup()
    // Changing group starts from scratch: no draft or animation leaks into the other one.
    return hasGroup ? <DailyDropCard key={groupId} /> : null
}

const DailyDropCard: React.FC = () => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { day, source, isLoading, error, refetch, myDrop, drop, react } = useGroupDay()
    const { data: history } = useGroupHistory()
    const { data: songs = NO_SONGS } = useQuery({
        queryKey: ['songs', groupId, userId],
        queryFn: () => songsService.getSongs(groupId!, userId!),
        enabled: !!groupId && !!userId,
    })
    const [editing, setEditing] = useState(false)
    /** Kept so nothing has to be typed again if saving fails. */
    const [draft, setDraft] = useState<Drop | null>(null)
    const [justUnlocked, setJustUnlocked] = useState(false)

    const ranked = useMemo(() => (day ? rankDrops(day) : []), [day])
    const ids = useMemo(() => ranked.map((item) => item.userId), [ranked])
    const { person, firstName } = usePeople(ids)

    const streak = userId ? dropStreak(userId, day, history ?? [], (key) => shiftDay(key, -1)) : 0
    const others = ranked.filter((item) => item.userId !== userId)
    const mine = ranked.find((item) => item.userId === userId)
    const canChange = !!mine && mine.points === 0
    const showForm = !myDrop || (editing && canChange)

    const submit = (next: Drop) => {
        const isFirst = !myDrop
        setDraft(next)
        setEditing(false)
        if (isFirst) {
            setJustUnlocked(true)
            haptic([12, 40, 18])
            playUnlock()
        }
        drop.mutate(next)
    }

    return (
        <section className="hero-card" aria-label="Tema del día">
            <header className="flex items-start justify-between gap-3 px-5 pt-5">
                <div className="min-w-0">
                    <h2 className="font-headline text-2xl font-extrabold leading-tight tracking-tight text-white">
                        {myDrop ? 'Los temas de hoy' : '¿Qué suena hoy en tu cabeza?'}
                    </h2>
                    <TimeLeft />
                </div>
                {streak > 1 ? (
                    <span className="badge-amber tabular shrink-0" title="Días seguidos soltando tema">
                        <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                        {streak} días
                    </span>
                ) : null}
            </header>

            <div className="p-5 pt-4">
                {isLoading ? (
                    <div className="space-y-3" role="status" aria-label="Cargando los temas de hoy">
                        <Skeleton className="h-12 w-full rounded-2xl" />
                        <Skeleton className="h-14 w-full rounded-2xl" />
                    </div>
                ) : !day ? (
                    <ErrorNotice title="No pudimos cargar los temas de hoy" error={error} onRetry={() => void refetch()} />
                ) : (
                    <>
                        {showForm ? (
                            <DropForm
                                songs={songs}
                                initial={myDrop ?? draft}
                                waiting={others.length}
                                saving={drop.isPending}
                                onSubmit={submit}
                                onCancel={myDrop ? () => setEditing(false) : undefined}
                            />
                        ) : null}

                        {myDrop ? (
                            showForm ? null : (
                                <DropList
                                    ranked={ranked}
                                    songs={songs}
                                    userId={userId}
                                    animate={justUnlocked}
                                    myVotes={userId ? day.reactions[userId] : undefined}
                                    person={person}
                                    onReact={(targetId, reaction) => {
                                        haptic()
                                        react.mutate({ targetId, reaction })
                                    }}
                                    onChange={canChange ? () => setEditing(true) : undefined}
                                />
                            )
                        ) : others.length > 0 ? (
                            <LockedList names={others.map((item) => ({ id: item.userId, name: firstName(item.userId), avatar: person(item.userId)?.avatar_url }))} />
                        ) : null}

                        {source === 'local' ? (
                            <p className="mt-4 text-xs leading-relaxed text-gray-400">
                                De momento lo que sueltes solo se ve en este dispositivo. Se compartirá con el grupo cuando se active en el servidor.
                            </p>
                        ) : null}
                    </>
                )}
            </div>
        </section>
    )
}

/** On its own so the minute tick does not re-render the whole card. */
const TimeLeft: React.FC = () => (
    <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-400">
        <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
            Se cierra en <span className="tabular font-semibold text-gray-200">{useTimeLeft()}</span>
        </span>
    </p>
)

// ------------------------------------------------------------ form

interface DropFormProps {
    songs: Song[]
    initial: Drop | null
    /** Friends whose song is waiting behind the lock. */
    waiting: number
    saving: boolean
    onSubmit: (drop: Drop) => void
    onCancel?: () => void
}

const DropForm: React.FC<DropFormProps> = ({ songs, initial, waiting, saving, onSubmit, onCancel }) => {
    const [songId, setSongId] = useState(initial?.song_id ?? null)
    const [title, setTitle] = useState(initial?.title ?? '')
    const [artist, setArtist] = useState(initial?.artist ?? '')
    const [link, setLink] = useState(initial?.link ?? '')
    const [note, setNote] = useState(initial?.note ?? '')
    const [touched, setTouched] = useState(false)

    const picked = songId ? songs.find((song) => song.id === songId) : undefined
    const matches = useMemo(() => {
        const tokens = normalizeName(title).split(' ').filter(Boolean)
        if (picked || tokens.length === 0) return []
        return songs
            .filter((song) => {
                const text = normalizeName(`${song.title} ${song.artist_name}`)
                return tokens.every((token) => text.includes(token))
            })
            .slice(0, 4)
    }, [songs, title, picked])

    const cleanTitle = (picked?.title ?? title).trim().slice(0, TITLE_MAX)
    const cleanLink = safeLink(link)
    const linkError = !picked && link.trim() && !cleanLink ? 'Pega un enlace completo, que empiece por https://.' : null
    const titleError = cleanTitle ? null : link.trim() ? 'Escribe también el título de la canción.' : 'Elige una canción o escribe su título.'

    const changeTitle = (value: string) => {
        // Pasting a link here is the natural thing to do: put it where it belongs.
        if (/^https?:\/\//i.test(value.trim())) setLink(value.trim())
        else setTitle(value)
    }

    const pick = (song: Song) => {
        haptic()
        setSongId(song.id)
        setTitle(song.title)
    }

    const submit = (event: React.FormEvent) => {
        event.preventDefault()
        setTouched(true)
        if (titleError || linkError) {
            document.getElementById(titleError ? 'drop-title' : 'drop-link')?.focus()
            return
        }
        if (saving) return
        onSubmit({
            title: cleanTitle,
            artist: (picked?.artist_name ?? artist).trim().slice(0, TITLE_MAX) || null,
            link: picked ? null : cleanLink,
            note: note.trim().slice(0, NOTE_MAX) || null,
            song_id: picked?.id ?? null,
            at: initial?.at ?? new Date().toISOString(),
        })
    }

    return (
        <form onSubmit={submit} noValidate className="space-y-3">
            {picked ? (
                <div className="flex items-center gap-3 rounded-2xl border border-brand-500/30 bg-brand-500/10 p-2 pr-1">
                    <Cover src={picked.cover_url} alt="" seed={picked.id} className="h-12 w-12 rounded-xl" />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-white">{picked.title}</span>
                        <span className="block truncate text-xs text-gray-400">{picked.artist_name}</span>
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            setSongId(null)
                            setTitle('')
                        }}
                        className="icon-btn"
                        aria-label="Elegir otra canción"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>
            ) : (
                <div>
                    <label className="label" htmlFor="drop-title">
                        Tu tema del día
                    </label>
                    <input
                        id="drop-title"
                        value={title}
                        maxLength={TITLE_MAX}
                        autoComplete="off"
                        placeholder="Título, artista o enlace"
                        onChange={(event) => changeTitle(event.target.value)}
                        aria-invalid={touched && !!titleError}
                        aria-describedby={touched && titleError ? 'drop-title-error' : undefined}
                        className="input"
                    />
                    {touched && titleError ? (
                        <p id="drop-title-error" className="field-error">
                            {titleError}
                        </p>
                    ) : null}

                    {matches.length > 0 ? (
                        <ul className="mt-2 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-black/10" aria-label="Canciones del grupo">
                            {matches.map((song) => (
                                <li key={song.id}>
                                    <button type="button" onClick={() => pick(song)} className="flex min-h-[3.25rem] w-full items-center gap-3 px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04] active:bg-white/[0.07]">
                                        <Cover src={song.cover_url} alt="" seed={song.id} className="h-10 w-10 rounded-lg" iconClassName="h-4 w-4" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-white">{song.title}</span>
                                            <span className="block truncate text-xs text-gray-400">{song.artist_name}</span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : null}

                    {title.trim() || link ? (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className="label" htmlFor="drop-artist">
                                    Artista <span className="font-normal text-gray-500">(opcional)</span>
                                </label>
                                <input id="drop-artist" value={artist} maxLength={TITLE_MAX} autoComplete="off" onChange={(event) => setArtist(event.target.value)} className="input" />
                            </div>
                            <div>
                                <label className="label" htmlFor="drop-link">
                                    Enlace <span className="font-normal text-gray-500">(opcional)</span>
                                </label>
                                <input
                                    id="drop-link"
                                    type="url"
                                    inputMode="url"
                                    autoComplete="off"
                                    placeholder="https://"
                                    value={link}
                                    onChange={(event) => setLink(event.target.value)}
                                    aria-invalid={!!linkError}
                                    aria-describedby={linkError ? 'drop-link-error' : undefined}
                                    className="input"
                                />
                                {linkError ? (
                                    <p id="drop-link-error" className="field-error">
                                        {linkError}
                                    </p>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                </div>
            )}

            {picked || title.trim() || link ? (
                <div>
                    <div className="mb-2 flex items-baseline justify-between">
                        <label className="label !mb-0" htmlFor="drop-note">
                            Nota <span className="font-normal text-gray-500">(opcional)</span>
                        </label>
                        <span className={cn('tabular text-xs', note.length >= NOTE_MAX ? 'text-amber-300' : 'text-gray-500')}>
                            {note.length}/{NOTE_MAX}
                        </span>
                    </div>
                    <input id="drop-note" value={note} maxLength={NOTE_MAX} autoComplete="off" placeholder="Por qué hoy, por qué esta" onChange={(event) => setNote(event.target.value)} className="input" />
                </div>
            ) : null}

            <div className="flex gap-2">
                {onCancel ? (
                    <button type="button" onClick={onCancel} className="btn-secondary flex-1">
                        Cancelar
                    </button>
                ) : null}
                <button type="submit" disabled={saving} className="btn-primary flex-1 !min-h-[3rem]">
                    {onCancel ? 'Cambiar mi tema' : waiting > 0 ? `Soltar mi tema y ver ${waiting === 1 ? 'el que espera' : `los ${waiting} que esperan`}` : 'Soltar mi tema'}
                </button>
            </div>
        </form>
    )
}

// ------------------------------------------------------------ locked

/** Friends' songs before sharing yours. The real titles never reach the page. */
const LockedList: React.FC<{ names: Array<{ id: string; name: string; avatar: string | null | undefined }> }> = ({ names }) => (
    <ul className="mt-5 space-y-2">
        {names.map(({ id, name, avatar }, index) => (
            <li key={id} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5">
                <Avatar src={avatar} name={name} size="md" />
                <span className="sr-only">{name} ya ha soltado su tema. Se verá cuando sueltes el tuyo.</span>
                <span aria-hidden="true" className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-gray-400">{name}</span>
                    <span className="mt-1.5 block h-3.5 rounded-full bg-gradient-to-r from-brand-300 to-accent-soft opacity-50 blur-[5px]" style={{ width: `${58 + ((index * 17) % 34)}%` }} />
                </span>
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.06] text-gray-300">
                    <Lock className="h-4 w-4" />
                </span>
            </li>
        ))}
    </ul>
)

// ------------------------------------------------------------ unlocked

interface DropListProps {
    ranked: RankedDrop[]
    songs: Song[]
    userId: string | null
    /** Plays the unlocking sequence once. */
    animate: boolean
    myVotes: Record<string, ReactionKind> | undefined
    person: ReturnType<typeof usePeople>['person']
    onReact: (targetId: string, reaction: ReactionKind | null) => void
    onChange?: () => void
}

const DropList: React.FC<DropListProps> = ({ ranked, songs, userId, animate, myVotes, person, onReact, onChange }) => {
    const reducedMotion = useReducedMotion()
    const setQueue = usePlayerStore((state) => state.setQueue)
    const currentId = useAdvancedPlayerStore((state) => state.currentSong?.id ?? null)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const togglePlayPause = useAdvancedPlayerStore((state) => state.togglePlayPause)

    // The leader goes first; the rest keep their order so rows do not jump while you vote.
    const leader = ranked[0]?.points > 0 ? ranked[0] : null
    const rows = useMemo(
        () => ranked.slice().sort((a, b) => Number(b === leader) - Number(a === leader) || a.drop.at.localeCompare(b.drop.at)),
        [ranked, leader]
    )
    const playable = useMemo(() => {
        const byId = new Map(songs.map((song) => [song.id, song]))
        return rows.flatMap(({ drop }) => (drop.song_id && byId.get(drop.song_id)) || [])
    }, [rows, songs])

    const play = (songId: string) => {
        if (currentId === songId) void togglePlayPause()
        else setQueue(playable, playable.findIndex((song) => song.id === songId))
    }

    return (
        <>
            <ul className="space-y-2.5">
                {rows.map((item, index) => {
                    const { drop, counts } = item
                    const isMine = item.userId === userId
                    const owner = person(item.userId)
                    const song = playable.find((candidate) => candidate.id === drop.song_id)
                    const link = safeLink(drop.link)
                    const isCurrent = !!song && currentId === song.id
                    const reveal = animate && !isMine && !reducedMotion
                    const name = isMine ? 'Tú' : firstNameOf(owner?.display_name)

                    return (
                        <motion.li
                            key={item.userId}
                            layout="position"
                            initial={reveal ? { opacity: 0.35, filter: 'blur(14px)', scale: 0.96 } : false}
                            animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
                            transition={{ duration: 0.55, delay: reveal ? 0.18 + index * 0.11 : 0, ease: [0.2, 0.8, 0.2, 1], layout: { duration: 0.3, delay: 0 } }}
                            className={cn('rounded-2xl border p-3', item === leader ? 'border-amber-300/40 bg-amber-300/[0.07]' : 'border-white/[0.06] bg-white/[0.04]')}
                        >
                            {item === leader ? <p className="mb-2 text-xs font-semibold text-amber-300">👑 Temazo del día, de momento</p> : null}
                            <div className="flex items-center gap-3">
                                {song ? (
                                    <button type="button" onClick={() => play(song.id)} className="relative shrink-0 rounded-xl transition-transform active:scale-95" aria-label={`${isCurrent && isPlaying ? 'Pausar' : 'Reproducir'} ${drop.title}`}>
                                        <Cover src={song.cover_url} alt="" seed={song.id} sizes="56px" className="h-14 w-14 rounded-xl">
                                            <span className="absolute inset-0 grid place-items-center bg-[rgb(0_0_0/0.38)] text-[#fff]">
                                                {isCurrent ? <EqualizerBars playing={isPlaying} /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
                                            </span>
                                        </Cover>
                                    </button>
                                ) : (
                                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-300">
                                        <Music className="h-5 w-5" aria-hidden="true" />
                                    </span>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[15px] font-bold leading-snug text-white">{drop.title}</p>
                                    {drop.artist ? <p className="truncate text-xs text-gray-400">{drop.artist}</p> : null}
                                    <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-400">
                                        <Avatar src={owner?.avatar_url} name={owner?.display_name ?? name} size="xs" className="!h-4 !w-4 !text-[7px]" />
                                        <span className="truncate">{name}</span>
                                    </div>
                                </div>
                                {link ? (
                                    <a href={link} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={`Abrir el enlace de ${drop.title}`}>
                                        <ExternalLink className="h-[18px] w-[18px]" />
                                    </a>
                                ) : null}
                            </div>

                            {drop.note ? <p className="mt-2.5 break-words text-sm leading-snug text-gray-200">“{drop.note}”</p> : null}

                            {isMine ? (
                                <div className="mt-2 flex min-h-[2.75rem] items-center justify-between gap-2">
                                    <p className="tabular text-sm text-gray-400">
                                        {item.points > 0
                                            ? REACTIONS.filter(({ kind }) => counts[kind] > 0).map(({ kind, emoji, label }) => (
                                                  <span key={kind} className="mr-3" aria-label={`${counts[kind]} de ${label}`}>
                                                      {emoji} {counts[kind]}
                                                  </span>
                                              ))
                                            : 'Todavía sin votos'}
                                    </p>
                                    {onChange ? (
                                        <button type="button" onClick={onChange} className="btn-ghost -mr-2">
                                            <PencilLine className="h-4 w-4" />
                                            Cambiar
                                        </button>
                                    ) : (
                                        <Check className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                                    )}
                                </div>
                            ) : (
                                <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label={`Votar el tema de ${name}`}>
                                    {REACTIONS.map(({ kind, emoji, label }) => {
                                        const active = myVotes?.[item.userId] === kind
                                        return (
                                            <button
                                                key={kind}
                                                type="button"
                                                aria-pressed={active}
                                                aria-label={`${label}, ${counts[kind]}`}
                                                title={label}
                                                onClick={() => onReact(item.userId, active ? null : kind)}
                                                className={cn(
                                                    'tabular flex min-h-[2.75rem] items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-95',
                                                    active ? 'border-brand-400/60 bg-brand-500/20 text-white' : 'border-white/[0.08] bg-white/[0.03] text-gray-400 hover:bg-white/[0.07]'
                                                )}
                                            >
                                                <span aria-hidden="true" className={cn('text-lg leading-none transition-transform duration-200', active && 'scale-125')}>
                                                    {emoji}
                                                </span>
                                                {counts[kind] > 0 ? counts[kind] : null}
                                            </button>
                                        )
                                    })}
                                </div>
                            )}
                        </motion.li>
                    )
                })}
            </ul>
            {rows.length === 1 ? <p className="mt-3 text-sm text-gray-400">Nadie más ha soltado el suyo todavía. Aparecerán aquí según lleguen.</p> : null}
            <Announce text={animate ? 'Temas desbloqueados' : ''} />
        </>
    )
}

/** Tells screen readers once that the songs are now visible. */
const Announce: React.FC<{ text: string }> = ({ text }) => {
    const [message, setMessage] = useState('')
    useEffect(() => {
        setMessage(text)
    }, [text])
    return (
        <p className="sr-only" role="status">
            {message}
        </p>
    )
}

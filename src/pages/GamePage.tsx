import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Music2, Play, RotateCcw, Square, Users, X } from 'lucide-react'
import { usePlayerStore } from '@app/store/player.store'
import { Avatar } from '@components/common/Avatar'
import { Cover } from '@components/music/Cover'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { ListSkeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader, SectionHeader } from '@components/ui/PageHeader'
import { Tabs } from '@components/ui/Tabs'
import { buildRounds, MAX_SCORE, MIN_SONGS, playableSongs, ROUNDS, STAGES, standings, type Round } from '@features/game/quiz'
import { useSnippet } from '@features/game/useSnippet'
import { shiftDay, useTimeLeft } from '@features/group-life/day'
import { useGroupDay, useGroupHistory } from '@features/group-life/hooks'
import { useGroupMembers, useGroupSongs } from '@features/music/hooks/useMusicLibrary'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { ROUTES } from '@lib/constants'
import { deviceStorage, storageNamespace } from '@lib/demo/flag'
import { nowIso } from '@lib/firebase/db'
import { cn } from '@lib/utils'

/** Half-played games survive a reload, so leaving does not give a second chance. */
function useSavedMarks(key: string) {
    const [marks, setMarks] = useState<number[]>(() => {
        try {
            const saved = JSON.parse(deviceStorage().getItem(key) ?? '[]') as unknown
            return Array.isArray(saved) ? saved.filter((mark): mark is number => typeof mark === 'number').slice(0, ROUNDS) : []
        } catch {
            return []
        }
    })
    const add = (mark: number): number[] => {
        const next = [...marks, mark]
        setMarks(next)
        try {
            deviceStorage().setItem(key, JSON.stringify(next))
        } catch {
            // Without storage the game still works.
        }
        return next
    }
    return { marks, add }
}

const GamePage: React.FC = () => {
    const { userId } = useAuth()
    const { groupId, hasGroup } = useActiveGroup()
    const songs = useGroupSongs()
    const { today, day, isLoading, error, refetch, myGame } = useGroupDay()
    const rounds = useMemo(() => (songs.data && groupId ? buildRounds(songs.data, groupId, today) : []), [songs.data, groupId, today])
    const available = songs.data ? playableSongs(songs.data, today).length : 0

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader back={ROUTES.DASHBOARD} title="¿Cuál es?" description="Cinco trozos de canciones vuestras, los mismos para todo el grupo. Una partida al día." />
            {!hasGroup ? (
                <EmptyState icon={<Users className="h-6 w-6" />} title="Hace falta un grupo" description="El juego usa las canciones que subís entre todos." action={<Link to={ROUTES.GROUPS} className="btn-primary">Ver mis grupos</Link>} />
            ) : error || songs.error ? (
                <ErrorNotice title="No pudimos preparar la partida" error={error ?? songs.error} onRetry={() => void Promise.all([refetch(), songs.refetch()])} />
            ) : isLoading || songs.isLoading || !day ? (
                <ListSkeleton count={4} />
            ) : myGame ? (
                <Results rounds={rounds} marks={myGame.marks} />
            ) : rounds.length < ROUNDS ? (
                <EmptyState
                    icon={<Music2 className="h-6 w-6" />}
                    title={`Faltan ${MIN_SONGS - available} ${MIN_SONGS - available === 1 ? 'canción' : 'canciones'}`}
                    description="Para jugar hacen falta cinco canciones con títulos distintos. Las que subáis hoy entran mañana."
                    action={<Link to={`${ROUTES.MUSIC}?subir=1`} className="btn-primary">Subir una canción</Link>}
                />
            ) : (
                <Game key={`${groupId}-${today}`} rounds={rounds} storageKey={`${storageNamespace}:game:${groupId}:${userId}:${today}`} />
            )}
            {hasGroup && day ? <Leaderboard /> : null}
        </div>
    )
}

/** Games already sent in this visit: a rejected result waits for the button instead of retrying forever. */
const sent = new Set<string>()

const Game: React.FC<{ rounds: Round[]; storageKey: string }> = ({ rounds, storageKey }) => {
    const { game } = useGroupDay()
    const { marks, add } = useSavedMarks(storageKey)
    const [answer, setAnswer] = useState<string | null>(null)
    const [stage, setStage] = useState(0)
    // While the answer is on screen its mark is already counted.
    const index = marks.length - (answer ? 1 : 0)
    const round = rounds[index]
    const { status, heard, ready, play, stop, retry } = useSnippet(round)
    const { mutate, isPending } = game
    const finished = marks.length >= ROUNDS

    const save = (all: number[]) => {
        sent.add(storageKey)
        mutate({ score: all.reduce((sum, mark) => sum + mark, 0), marks: all, at: nowIso() })
    }

    // Reloaded right after the last answer: the result was never sent.
    useEffect(() => {
        if (finished && !answer && !sent.has(storageKey)) save(marks)
         
    }, [])

    if (!round) {
        return (
            <EmptyState
                title={isPending ? 'Guardando tu puntuación…' : 'Tu puntuación no se ha guardado'}
                action={isPending ? undefined : <button type="button" onClick={() => save(marks)} className="btn-primary">Guardar ahora</button>}
            />
        )
    }

    const guess = (songId: string | null) => {
        if (answer) return
        stop()
        setAnswer(songId ?? 'skipped')
        add(songId === round.song.id ? STAGES[stage].points : 0)
    }
    const goOn = () => {
        stop()
        if (finished) return save(marks)
        setAnswer(null)
        setStage(0)
    }

    const seconds = STAGES[stage].seconds
    const busy = status === 'playing' || status === 'loading'
    const right = answer === round.song.id

    return (
        <section className="space-y-5" aria-label={`Canción ${index + 1} de ${ROUNDS}`}>
            <ol className="flex gap-1.5" aria-hidden="true">
                {rounds.map((item, position) => (
                    <li key={item.song.id} className={cn('h-1.5 flex-1', position < marks.length ? (marks[position] > 0 ? 'bg-white' : 'bg-white/35') : 'bg-white/[0.12]')} />
                ))}
            </ol>

            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={() => (busy ? stop() : play(answer ? 10 : seconds))}
                    disabled={!ready}
                    className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-brand-500 text-on-brand transition-transform active:scale-95 disabled:opacity-40"
                    aria-label={busy ? 'Parar' : `Escuchar ${answer ? 10 : seconds} segundos`}
                >
                    {busy ? <Square className="h-7 w-7 fill-current" /> : <Play className="ml-1 h-8 w-8 fill-current" />}
                </button>
                <div className="min-w-0 flex-1">
                    <p className="text-lg font-bold text-white">
                        {answer ? (right ? `Es esa: ${marks[index]} puntos` : 'No era esa') : `${seconds} segundos, ${STAGES[stage].points} puntos`}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden bg-white/[0.14]">
                        <div className="h-full bg-white" style={{ width: `${Math.min(100, (heard / STAGES[STAGES.length - 1].seconds) * 100)}%` }} />
                    </div>
                    {!answer && stage < STAGES.length - 1 ? (
                        <button
                            type="button"
                            onClick={() => {
                                setStage(stage + 1)
                                play(STAGES[stage + 1].seconds)
                            }}
                            disabled={!ready}
                            className="btn-ghost -ml-3 mt-1 !text-gray-300"
                        >
                            Oír {STAGES[stage + 1].seconds} segundos por {STAGES[stage + 1].points} puntos
                        </button>
                    ) : null}
                </div>
            </div>

            {status === 'error' ? (
                <div className="notice-warning flex flex-wrap items-center gap-2" role="alert">
                    <span className="min-w-0 flex-1">Esta canción no se ha podido cargar.</span>
                    <button type="button" onClick={retry} className="btn-secondary">
                        <RotateCcw className="h-4 w-4" />
                        Reintentar
                    </button>
                    {!answer ? (
                        <button type="button" onClick={() => guess(null)} className="btn-ghost">
                            Saltarla
                        </button>
                    ) : null}
                </div>
            ) : null}

            <div className="space-y-2">
                {round.options.map((option) => {
                    const isRight = option.id === round.song.id
                    const chosen = option.id === answer
                    return (
                        <button
                            key={option.id}
                            type="button"
                            disabled={!!answer}
                            onClick={() => guess(option.id)}
                            className={cn(
                                'flex min-h-[4rem] w-full items-center gap-3 rounded-xl px-4 text-left transition-colors duration-200',
                                !answer && 'bg-white/[0.06] active:bg-white/[0.14] md:hover:bg-white/[0.1]',
                                answer && isRight && 'bg-white text-black',
                                answer && !isRight && 'bg-white/[0.04]'
                            )}
                        >
                            <span className="min-w-0 flex-1">
                                <span className={cn('block truncate text-base font-bold', answer && isRight ? 'text-black' : answer ? 'text-gray-400' : 'text-white')}>{option.title}</span>
                                <span className={cn('block truncate text-sm', answer && isRight ? 'text-black/75' : 'text-gray-400')}>{option.artist_name}</span>
                            </span>
                            {answer && isRight ? <Check className="h-5 w-5 shrink-0" aria-label="Correcta" /> : null}
                            {answer && chosen && !isRight ? <X className="h-5 w-5 shrink-0 text-gray-400" aria-label="Tu respuesta" /> : null}
                        </button>
                    )
                })}
            </div>

            {answer ? (
                <button type="button" onClick={goOn} className="btn-primary w-full !min-h-[3.25rem] text-base" autoFocus>
                    {finished ? 'Ver mi puntuación' : 'Siguiente'}
                    <ArrowRight className="h-5 w-5" />
                </button>
            ) : null}
        </section>
    )
}

const Results: React.FC<{ rounds: Round[]; marks: number[] }> = ({ rounds, marks }) => {
    const setQueue = usePlayerStore((state) => state.setQueue)
    const timeLeft = useTimeLeft()
    const score = marks.reduce((sum, mark) => sum + mark, 0)
    const list = rounds.map((round) => round.song)
    return (
        <section>
            <p className="font-headline text-6xl font-extrabold leading-none text-white">
                {score}
                <span className="ml-2 text-2xl text-gray-400">de {MAX_SCORE}</span>
            </p>
            <p className="mt-2 text-[15px] text-gray-400">La siguiente partida sale en {timeLeft}.</p>
            {list.length === ROUNDS ? (
                <ol className="mt-5 space-y-1">
                    {list.map((song, index) => (
                        <li key={song.id}>
                            <button type="button" onClick={() => setQueue(list, index)} className="flex min-h-[4rem] w-full items-center gap-3 rounded-xl px-1.5 text-left active:bg-white/[0.06] md:hover:bg-white/[0.05]" aria-label={`Reproducir ${song.title}`}>
                                <Cover src={song.cover_url} alt="" seed={song.id} className="h-12 w-12 rounded-lg" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-base font-semibold text-white">{song.title}</span>
                                    <span className="block truncate text-sm text-gray-400">{song.artist_name}</span>
                                </span>
                                <span className={cn('tabular text-base font-bold', marks[index] > 0 ? 'text-white' : 'text-gray-500')}>{marks[index] ?? 0}</span>
                            </button>
                        </li>
                    ))}
                </ol>
            ) : null}
        </section>
    )
}

const Leaderboard: React.FC = () => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { today, day } = useGroupDay()
    const { data: history } = useGroupHistory()
    const { data: members } = useGroupMembers(groupId)
    const [range, setRange] = useState<'today' | 'week'>('today')
    const rows = useMemo(() => {
        const since = shiftDay(today, -6)
        return standings(range === 'today' ? [day] : [day, ...(history ?? []).filter((item) => item.day >= since)])
    }, [range, day, history, today])
    const byId = new Map((members ?? []).map((member) => [member.user_id, member.profile]))

    return (
        <section>
            <SectionHeader title="Quién acierta más" />
            <Tabs
                active={range}
                onChange={(value) => setRange(value as 'today' | 'week')}
                items={[
                    { label: 'Hoy', value: 'today' },
                    { label: 'Últimos 7 días', value: 'week' },
                ]}
            />
            {rows.length === 0 ? (
                <p className="mt-4 text-[15px] text-gray-400">{range === 'today' ? 'Hoy todavía no ha jugado nadie.' : 'Nadie ha jugado esta semana.'}</p>
            ) : (
                <ol className="mt-3">
                    {rows.map((row, index) => (
                        <li key={row.userId} className="flex min-h-[3.5rem] items-center gap-3 border-b border-white/[0.1] last:border-0">
                            <span className="tabular w-6 text-right text-base font-bold text-gray-400">{index + 1}</span>
                            <Avatar src={byId.get(row.userId)?.avatar_url} name={byId.get(row.userId)?.display_name} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">
                                {row.userId === userId ? 'Tú' : byId.get(row.userId)?.display_name ?? 'Alguien'}
                            </span>
                            <span className="tabular text-base font-bold text-white">{row.score}</span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    )
}

export default GamePage

import React, { useCallback, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Users, Volume2, VolumeX } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { remainingCents } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { firstNameOf } from '@features/group-life/components/usePeople'
import { randomInt, RouletteWheel, type RouletteWheelHandle, type WheelSlice } from '@features/group-life/components/RouletteWheel'
import { useGroupDay } from '@features/group-life/hooks'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { ROUTES } from '@lib/constants'
import { isSoundOn, playUnlock, setSoundOn } from '@lib/feedback'
import { newId, nowIso } from '@lib/firebase/db'
import { cn, formatMoney } from '@lib/utils'
import { DebtError, debtsService } from '@services/debts.service'
import { groupsService } from '@services/groups.service'
import type { RouletteSpin, SpinMode } from '@features/group-life/types'
import type { Debt, GroupMember } from '@/types'

const STAKES = [100, 200, 500]
const DOUBLE_LIMIT_CENTS = 1000
const ROUND_MAX = 8
const NO_MEMBERS: GroupMember[] = []
const NO_DEBTS: Debt[] = []

const MODES: Array<{ value: SpinMode; label: string }> = [
    { value: 'stake', label: 'Apuesta' },
    { value: 'double', label: 'Doble o nada' },
    { value: 'round', label: 'Quién paga' },
]

type Phase = 'ready' | 'spinning' | 'saving' | 'done' | 'failed'

/** One launch, frozen when it starts: changing the form later cannot change what gets written. */
interface Launch {
    spin: RouletteSpin
    debt: Debt | null
    doubled: boolean
    headline: string
    detail: string
    /** Set as soon as the result starts being written, so there is a single debt movement. */
    claimed: boolean
}

const money = (cents: number, currency: string = 'EUR') => formatMoney(centsToAmount(cents), currency)

const RoulettePage: React.FC = () => {
    const { groupId, activeGroup } = useActiveGroup()
    return (
        <div className="page-shell animate-fade-in">
            <PageHeader back={ROUTES.DEBTS} title="La ruleta" description="Que decida ella." />
            {groupId ? (
                // A different group is a different table: nothing in progress carries over.
                <Table key={groupId} groupId={groupId} groupName={activeGroup?.name ?? 'el grupo'} />
            ) : (
                <EmptyState icon={<Users className="h-6 w-6" />} title="Sin grupo activo" description="Elige un grupo arriba para jugar con su gente." />
            )}
        </div>
    )
}

const Table: React.FC<{ groupId: string; groupName: string }> = ({ groupId, groupName }) => {
    const { userId } = useAuth()
    const queryClient = useQueryClient()
    const { spin: recordSpin } = useGroupDay()
    const wheel = useRef<RouletteWheelHandle | null>(null)
    const stage = useRef<HTMLDivElement | null>(null)
    const launch = useRef<Launch | null>(null)

    const [mode, setMode] = useState<SpinMode>('stake')
    const [rivalId, setRivalId] = useState<string | null>(null)
    const [stake, setStake] = useState(STAKES[0])
    const [debtId, setDebtId] = useState<string | null>(null)
    const [excluded, setExcluded] = useState<Set<string>>(() => new Set())
    const [phase, setPhase] = useState<Phase>('ready')
    const [result, setResult] = useState<Launch | null>(null)
    const [failure, setFailure] = useState('')
    const [sound, setSound] = useState(isSoundOn)

    const membersQuery = useQuery({ queryKey: ['members', groupId], queryFn: () => groupsService.getGroupMembers(groupId) })
    const debtsQuery = useQuery({ queryKey: ['debts', groupId], queryFn: () => debtsService.getDebts(groupId) })
    const members = membersQuery.data ?? NO_MEMBERS
    const debts = debtsQuery.data ?? NO_DEBTS

    const others = useMemo(() => members.filter((member) => member.user_id !== userId), [members, userId])
    const nameOf = useCallback((id: string) => firstNameOf(members.find((member) => member.user_id === id)?.profile?.display_name), [members])
    const rival = others.find((member) => member.user_id === rivalId) ?? others[0]

    const doubles = useMemo(
        () =>
            debts.filter((item) => {
                const cents = remainingCents(item)
                return cents > 0 && cents <= DOUBLE_LIMIT_CENTS && (item.creditor_id === userId || item.debtor_id === userId)
            }),
        [debts, userId]
    )
    // Once a debt has been picked or played, never jump to another one by itself.
    const debt = debtId ? doubles.find((item) => item.id === debtId) : doubles[0]
    const round = useMemo(() => members.filter((member) => !excluded.has(member.user_id)).slice(0, ROUND_MAX), [members, excluded])

    /** Uids on the wheel, in slice order. Empty in double or nothing. */
    const players = useMemo(() => {
        if (mode === 'round') return round.map((member) => member.user_id)
        return mode === 'stake' && userId && rival ? [userId, rival.user_id] : []
    }, [mode, round, userId, rival])

    const slices = useMemo<WheelSlice[]>(() => {
        if (mode === 'double') return Array.from({ length: 8 }, (_, index) => ({ label: index % 2 === 0 ? 'Doble' : 'Nada', tone: index % 2 }))
        if (players.length === 0) return []
        // Everybody gets the same number of slices.
        const laps = Math.ceil(8 / players.length)
        return Array.from({ length: players.length * laps }, (_, index) => {
            const seat = index % players.length
            return { label: players[seat] === userId ? 'Tú' : nameOf(players[seat]), tone: seat }
        })
    }, [mode, players, userId, nameOf])

    const playable = mode === 'double' ? !!debt : players.length >= 2
    const busy = phase === 'spinning' || phase === 'saving' || phase === 'failed'

    /** Decides the result and freezes everything it implies, before the wheel moves. */
    const decide = (): number => {
        const index = randomInt(slices.length)
        const base = { id: newId(), at: nowIso(), mode }

        if (mode === 'double' && debt) {
            setDebtId(debt.id)
            const cents = remainingCents(debt)
            const doubled = index % 2 === 0
            const iOwe = debt.debtor_id === userId
            const other = nameOf(iOwe ? debt.creditor_id : debt.debtor_id)
            const twice = money(cents * 2, debt.currency)
            launch.current = {
                spin: {
                    ...base,
                    players: [debt.debtor_id, debt.creditor_id],
                    loser: doubled ? debt.debtor_id : debt.creditor_id,
                    winner: doubled ? debt.creditor_id : debt.debtor_id,
                    cents,
                    currency: debt.currency,
                },
                debt,
                doubled,
                claimed: false,
                headline: doubled ? 'Doble' : 'Nada',
                detail: !doubled
                    ? `La deuda de ${money(cents, debt.currency)} con ${other} queda saldada.`
                    : iOwe
                      ? `Ahora le debes ${twice} a ${other}.`
                      : `Ahora ${other} te debe ${twice}.`,
            }
        } else {
            const loser = players[index % players.length]
            const winner = mode === 'stake' ? players.find((id) => id !== loser) ?? null : null
            const iLose = loser === userId
            const isRound = mode === 'round'
            launch.current = {
                spin: { ...base, players, loser, winner, cents: isRound ? 0 : stake, currency: 'EUR' },
                debt: null,
                doubled: false,
                claimed: false,
                headline: iLose ? 'Te ha tocado' : isRound ? `Paga ${nameOf(loser)}` : `Pierde ${nameOf(loser)}`,
                detail: isRound
                    ? iLose
                        ? 'Esta ronda la pagas tú.'
                        : `La ruleta ha hablado: esta ronda es de ${nameOf(loser)}.`
                    : iLose
                      ? `Le debes ${money(stake)} a ${winner ? nameOf(winner) : 'tu rival'}.`
                      : `${nameOf(loser)} te debe ${money(stake)}.`,
            }
        }
        setResult(null)
        setFailure('')
        setPhase('spinning')
        // On a phone the wheel and its result do not fit under the options.
        stage.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        return index
    }

    /** Writes the single debt movement of a launch. Safe to repeat: the spin id identifies it. */
    const writeMoney = async ({ spin, debt: played, doubled }: Launch) => {
        if (!userId) throw new DebtError('permission', 'Necesitas iniciar sesión.')
        if (spin.mode === 'stake' && spin.winner) {
            await debtsService.createDebt(
                groupId,
                {
                    creditorId: spin.winner,
                    debtorId: spin.loser,
                    amount: centsToAmount(spin.cents),
                    currency: spin.currency,
                    concept: `Ruleta: ${nameOf(spin.winner)} gana a ${nameOf(spin.loser)}`,
                },
                spin.id
            )
            return
        }
        if (played) await debtsService.playDebt(played, userId, { spinId: spin.id, cents: spin.cents, doubled })
    }

    const settle = async (current: Launch) => {
        if (current.claimed) return
        current.claimed = true
        const hasMoney = current.spin.mode !== 'round'
        setResult(current)
        if (hasMoney) {
            setPhase('saving')
            try {
                await writeMoney(current)
            } catch (error) {
                // The same result can be tried again: it is only ever written once.
                current.claimed = false
                setFailure(error instanceof Error ? error.message : 'No se pudo apuntar.')
                setPhase('failed')
                void queryClient.invalidateQueries({ queryKey: ['debts', groupId] })
                return
            }
            void queryClient.invalidateQueries({ queryKey: ['debts', groupId] })
            void queryClient.invalidateQueries({ queryKey: ['debts-summary', groupId] })
            if (current.debt) void queryClient.invalidateQueries({ queryKey: ['debt', current.debt.id] })
        }
        recordSpin.mutate(current.spin)
        playUnlock()
        setPhase('done')
    }

    const onSettled = () => {
        if (launch.current) void settle(launch.current)
    }

    const change = (action: () => void) => {
        if (busy) return
        action()
        setResult(null)
        setPhase('ready')
    }

    const togglePlayer = (id: string) => {
        const inRound = round.some((member) => member.user_id === id)
        if (!inRound && round.length >= ROUND_MAX) return
        // Rebuilt from who is really in, so people left out by the limit count as excluded.
        const next = new Set(members.filter((member) => !round.includes(member)).map((member) => member.user_id))
        if (inRound) next.add(id)
        else next.delete(id)
        setExcluded(next)
    }

    const toggleSound = () => {
        setSoundOn(!sound)
        setSound(!sound)
    }

    const discard = () => {
        launch.current = null
        setResult(null)
        setPhase('ready')
    }

    if (membersQuery.isLoading) return <Skeleton className="mx-auto aspect-square w-full max-w-[21rem] rounded-full" />
    if (membersQuery.error && !membersQuery.data) {
        return <ErrorNotice title="No pudimos cargar a la gente del grupo" error={membersQuery.error} onRetry={() => void membersQuery.refetch()} />
    }
    if (others.length === 0) {
        return (
            <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="Te falta contrincante"
                description={`Todavía no hay nadie más en ${groupName}. Invita a alguien y volved a girarla.`}
            />
        )
    }

    /** What will be written, told before spinning. */
    const terms = (() => {
        if (mode === 'round') return players.length >= 2 ? 'Paga a quien señale la flecha. No se apunta ninguna deuda.' : 'Elige al menos a dos personas.'
        if (mode === 'stake') {
            const name = nameOf(rival.user_id)
            return `Pierde a quien señale la flecha. Si eres tú, se apunta que le debes ${money(stake)} a ${name}. Si es ${name}, se apunta que te los debe a ti.`
        }
        if (!debt) return doubles.length > 0 ? 'Elige la deuda que os jugáis ahora.' : ''
        const twice = money(remainingCents(debt) * 2, debt.currency)
        const iOwe = debt.debtor_id === userId
        const other = nameOf(iOwe ? debt.creditor_id : debt.debtor_id)
        return `Doble: ${iOwe ? `le deberás ${twice} a ${other}` : `${other} te deberá ${twice}`}. Nada: la deuda queda saldada.`
    })()

    return (
        <>
            <div role="radiogroup" aria-label="Tipo de partida" className="tab-strip">
                {MODES.map(({ value, label }) => (
                    <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={mode === value}
                        disabled={busy}
                        onClick={() => change(() => setMode(value))}
                        className={cn(
                            'min-h-[2.75rem] flex-1 rounded-full px-2 text-[13px] font-bold transition-colors disabled:opacity-60',
                            mode === value ? 'bg-gradient-to-br from-brand-300 to-brand-500 text-on-brand' : 'text-gray-400 hover:text-white'
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <fieldset disabled={busy} className="min-w-0 space-y-4 transition-opacity disabled:opacity-60">
                <legend className="sr-only">Preparar la partida</legend>
                {mode === 'stake' ? (
                    <>
                        <People members={others} label="¿Contra quién?" isSelected={(id) => id === rival.user_id} onSelect={(id) => change(() => setRivalId(id))} />
                        <div>
                            <p className="label">¿Cuánto?</p>
                            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Apuesta">
                                {STAKES.map((cents) => (
                                    <button
                                        key={cents}
                                        type="button"
                                        role="radio"
                                        aria-checked={stake === cents}
                                        data-active={stake === cents}
                                        onClick={() => change(() => setStake(cents))}
                                        className="chip tabular !min-h-[2.75rem] justify-center"
                                    >
                                        {cents / 100} €
                                    </button>
                                ))}
                            </div>
                        </div>
                    </>
                ) : null}

                {mode === 'double' && doubles.length > 0 ? (
                    <div>
                        <p className="label">¿Qué deuda os jugáis?</p>
                        <div className="space-y-2" role="radiogroup" aria-label="Deuda en juego">
                            {doubles.map((item) => {
                                const iOwe = item.debtor_id === userId
                                const selected = item.id === debt?.id
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={selected}
                                        onClick={() => change(() => setDebtId(item.id))}
                                        className={cn(
                                            'flex min-h-[3.5rem] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors',
                                            selected ? 'border-brand-400/60 bg-brand-500/15' : 'border-white/[0.08] bg-white/[0.03]'
                                        )}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold text-white">{item.concept}</span>
                                            <span className="block truncate text-xs text-gray-400">
                                                {iOwe ? `Le debes a ${nameOf(item.creditor_id)}` : `${nameOf(item.debtor_id)} te debe`}
                                            </span>
                                        </span>
                                        <span className={cn('tabular shrink-0 text-sm font-bold', iOwe ? 'text-red-300' : 'text-emerald-300')}>
                                            {money(remainingCents(item), item.currency)}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                ) : null}

                {mode === 'double' && doubles.length === 0 ? (
                    debtsQuery.error ? (
                        <ErrorNotice title="No pudimos cargar tus deudas" error={debtsQuery.error} onRetry={() => void debtsQuery.refetch()} />
                    ) : (
                        <p className="notice-info">
                            {debtsQuery.isLoading
                                ? 'Buscando deudas pequeñas…'
                                : `No tienes ninguna deuda abierta de ${money(DOUBLE_LIMIT_CENTS)} o menos con nadie de ${groupName}.`}
                        </p>
                    )
                ) : null}

                {mode === 'round' ? (
                    <People
                        members={members}
                        label={members.length > ROUND_MAX ? `¿Quién entra en la ronda? Hasta ${ROUND_MAX}` : '¿Quién entra en la ronda?'}
                        isSelected={(id) => players.includes(id)}
                        onSelect={(id) => change(() => togglePlayer(id))}
                    />
                ) : null}
            </fieldset>

            <div ref={stage} className="space-y-5">
                <div className="relative pt-3">
                    <button
                        type="button"
                        onClick={toggleSound}
                        className="icon-btn absolute right-0 top-0 z-[1]"
                        aria-label={sound ? 'Silenciar la ruleta' : 'Activar el sonido de la ruleta'}
                    >
                        {sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                    </button>
                    {slices.length > 0 ? <RouletteWheel ref={wheel} slices={slices} decide={decide} onSettled={onSettled} disabled={!playable || busy} /> : null}
                </div>

                <div aria-live="polite" className="min-h-[5.5rem] text-center">
                    {result ? (
                        <motion.div
                            key={result.spin.id}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                        >
                            <p className="font-headline text-3xl font-extrabold tracking-tight text-white">{result.headline}</p>
                            <p className="tabular mx-auto mt-1 max-w-sm text-sm text-gray-300">{result.detail}</p>
                            {phase === 'failed' ? (
                                <p className="mx-auto mt-2 max-w-sm text-sm text-red-300">No se ha apuntado en Cuentas. {failure}</p>
                            ) : result.spin.mode !== 'round' ? (
                                <p className="mt-1 text-xs text-gray-400">{phase === 'saving' ? 'Apuntándolo en Cuentas…' : 'Ya está apuntado en Cuentas.'}</p>
                            ) : null}
                        </motion.div>
                    ) : (
                        <p className="mx-auto max-w-sm text-sm leading-relaxed text-gray-300">{phase === 'spinning' ? 'Girando…' : terms}</p>
                    )}
                </div>
            </div>

            {phase === 'failed' && result ? (
                <div className="grid grid-cols-2 gap-2">
                    <button type="button" className="btn-secondary" onClick={discard}>
                        Descartar
                    </button>
                    <button type="button" className="btn-primary" onClick={() => void settle(result)}>
                        Volver a apuntarlo
                    </button>
                </div>
            ) : (
                <button type="button" disabled={!playable || busy} onClick={() => wheel.current?.spin()} className="btn-primary w-full !min-h-[3.25rem] text-base">
                    {phase === 'done' ? 'Girar otra vez' : 'Girar'}
                </button>
            )}
            {phase === 'done' && terms ? <p className="mx-auto max-w-sm text-center text-xs leading-relaxed text-gray-400">{terms}</p> : null}
        </>
    )
}

const People: React.FC<{
    members: GroupMember[]
    label: string
    isSelected: (id: string) => boolean
    onSelect: (id: string) => void
}> = ({ members, label, isSelected, onSelect }) => (
    <div>
        <p className="label">{label}</p>
        <div className="scroller-x !pb-0" role="group" aria-label={label}>
            {members.map((member) => {
                const selected = isSelected(member.user_id)
                return (
                    <button
                        key={member.user_id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelect(member.user_id)}
                        className={cn('flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5 py-1 transition-opacity', !selected && 'opacity-60')}
                    >
                        <span className={cn('rounded-full p-0.5 ring-2 transition', selected ? 'ring-brand-300' : 'ring-transparent')}>
                            <Avatar src={member.profile?.avatar_url} name={member.profile?.display_name} size="lg" />
                        </span>
                        <span className={cn('w-full truncate text-center text-xs', selected ? 'font-semibold text-white' : 'text-gray-400')}>
                            {firstNameOf(member.profile?.display_name)}
                        </span>
                    </button>
                )
            })}
        </div>
    </div>
)

export default RoulettePage

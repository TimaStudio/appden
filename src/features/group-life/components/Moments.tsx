import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Dices, BadgeCheck, Trophy } from 'lucide-react'
import { SectionHeader } from '@components/ui/PageHeader'
import { centsToAmount } from '@features/debts/split'
import { buildMoments, type Moment } from '@features/group-life/insights'
import { useGroupDay, useGroupHistory } from '@features/group-life/hooks'
import { firstNameOf, usePeople } from '@features/group-life/components/usePeople'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { ROUTES } from '@lib/constants'
import { cn, formatMoney, formatRelativeShort } from '@lib/utils'
import { debtsService } from '@services/debts.service'
import type { RouletteSpin } from '@features/group-life/types'

const LOOK: Record<Moment['kind'], { icon: typeof Dices; tone: string }> = {
    settled: { icon: BadgeCheck, tone: 'bg-emerald-400/12 text-emerald-300' },
    song: { icon: Trophy, tone: 'bg-amber-400/12 text-amber-300' },
    spin: { icon: Dices, tone: 'bg-brand-500/15 text-brand-300' },
}

const peopleIn = (moment: Moment): string[] =>
    moment.kind === 'song' ? [moment.winner.userId] : moment.kind === 'spin' ? [moment.spin.loser, ...(moment.spin.winner ? [moment.spin.winner] : [])] : []

/** Small timeline of the group, built only from data the app has already loaded. */
export const Moments: React.FC = () => {
    const { groupId } = useActiveGroup()
    const { day } = useGroupDay()
    const { data: history } = useGroupHistory()
    const { data: debts } = useQuery({
        queryKey: ['debts', groupId],
        queryFn: () => debtsService.getDebts(groupId!),
        enabled: !!groupId,
    })

    const moments = useMemo(() => buildMoments(debts ?? [], day, history ?? [], 8), [debts, day, history])
    const ids = useMemo(() => moments.flatMap(peopleIn), [moments])
    const { firstName } = usePeople(ids)

    if (moments.length === 0) return null

    return (
        <section>
            <SectionHeader title="Momentos" />
            <ol className="card relative overflow-hidden py-2">
                {/* The line that joins the moments. */}
                <span aria-hidden="true" className="absolute bottom-8 left-[2.1875rem] top-8 w-px bg-white/10" />
                {moments.map((moment) => {
                    const { icon: Icon, tone } = LOOK[moment.kind]
                    const row = (
                        <>
                            <span className="relative rounded-full bg-surface-700">
                                <span className={cn('grid h-10 w-10 place-items-center rounded-full', tone)}>
                                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                                </span>
                            </span>
                            <span className="min-w-0 flex-1 text-sm leading-snug text-gray-300 truncate-2">{describe(moment, firstName)}</span>
                            <time dateTime={moment.at} className="tabular shrink-0 text-xs text-gray-500">
                                {formatRelativeShort(moment.at)}
                            </time>
                        </>
                    )
                    const rowClass = 'relative flex min-h-[3.5rem] items-center gap-3 px-4 py-2'
                    return (
                        <li key={moment.id}>
                            {moment.kind === 'settled' ? (
                                <Link to={ROUTES.DEBT(moment.debt.id)} className={cn(rowClass, 'transition-colors hover:bg-white/[0.03] active:bg-white/[0.05]')}>
                                    {row}
                                </Link>
                            ) : (
                                <div className={rowClass}>{row}</div>
                            )}
                        </li>
                    )
                })}
            </ol>
        </section>
    )
}

const Strong: React.FC<{ children: React.ReactNode }> = ({ children }) => <strong className="font-semibold text-white">{children}</strong>

function describe(moment: Moment, firstName: (id: string) => string): React.ReactNode {
    if (moment.kind === 'settled') {
        const { debt } = moment
        return (
            <>
                <Strong>{firstNameOf(debt.debtor?.display_name)}</Strong> ha saldado {formatMoney(debt.amount, debt.currency)} con{' '}
                <Strong>{firstNameOf(debt.creditor?.display_name)}</Strong>
            </>
        )
    }
    if (moment.kind === 'song') {
        const { drop, userId } = moment.winner
        return (
            <>
                <Strong>{drop.title}</Strong>, de {firstName(userId)}, fue el temazo del día
            </>
        )
    }
    return describeSpin(moment.spin, firstName)
}

function describeSpin(spin: RouletteSpin, firstName: (id: string) => string): React.ReactNode {
    const money = formatMoney(centsToAmount(spin.cents), spin.currency)
    const loser = <Strong>{firstName(spin.loser)}</Strong>
    if (spin.mode === 'round' || !spin.winner) return <>La ruleta ha hablado: {loser} paga la ronda</>
    const winner = <Strong>{firstName(spin.winner)}</Strong>
    if (spin.mode === 'stake') {
        return (
            <>
                {winner} le ha ganado {money} a {loser} en la ruleta
            </>
        )
    }
    return (
        <>
            {winner} le ha ganado a {loser} un doble o nada de {money}
        </>
    )
}

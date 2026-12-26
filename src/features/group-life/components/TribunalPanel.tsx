import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, Crown, Dices, Receipt, Siren } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { SectionHeader } from '@components/ui/PageHeader'
import { computeMyBalances, remainingCents } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { firstNameOf } from '@features/group-life/components/usePeople'
import { ReminderSheet, type ReminderTarget } from '@features/group-life/components/ReminderSheet'
import { computeTribunal, type TribunalSeat } from '@features/group-life/insights'
import { useAuth } from '@hooks/useAuth'
import { ROUTES } from '@lib/constants'
import { cn, formatMoney } from '@lib/utils'
import type { Debt, DebtCurrency } from '@/types'

interface TribunalPanelProps {
    /** The group's debts, already loaded by the page. */
    debts: Debt[]
    onTicket: () => void
}

/** Who holds the crown, who holds the shame, and what to do about it. */
export const TribunalPanel: React.FC<TribunalPanelProps> = ({ debts, onTicket }) => {
    const { userId } = useAuth()
    const [reminder, setReminder] = useState<ReminderTarget | null>(null)
    const tribunal = useMemo(() => computeTribunal(debts), [debts])

    const debtors = useMemo<Array<ReminderTarget & { id: string; avatarUrl: string | null }>>(
        () =>
            computeMyBalances(debts, userId).flatMap((balance) =>
                balance.people
                    .filter((person) => person.netCents > 0)
                    .map((person) => {
                        const theirs = debts
                            .filter(
                                (debt) =>
                                    debt.creditor_id === userId &&
                                    debt.debtor_id === person.personId &&
                                    debt.currency === balance.currency &&
                                    remainingCents(debt) > 0
                            )
                            .sort((a, b) => a.created_at.localeCompare(b.created_at))
                        return {
                            id: `${person.personId}:${balance.currency}`,
                            personName: person.profile?.display_name ?? 'Alguien',
                            avatarUrl: person.profile?.avatar_url ?? null,
                            cents: person.netCents,
                            currency: balance.currency,
                            concept: theirs.length === 1 ? theirs[0].concept : null,
                            since: theirs[0]?.created_at ?? null,
                        }
                    })
            ),
        [debts, userId]
    )

    return (
        <section aria-label="Tribunal de deudas">
            <SectionHeader
                title="El tribunal"
                description={
                    tribunal.circulatingCents > 0 ? (
                        <>
                            Hay <span className="tabular font-semibold text-white">{formatMoney(centsToAmount(tribunal.circulatingCents), tribunal.currency)}</span> circulando en el grupo.
                        </>
                    ) : (
                        'Nadie debe nada. Se levanta la sesión.'
                    )
                }
            />

            <div className="card overflow-hidden">
                {tribunal.bank || tribunal.defaulter ? (
                    <div className="grid grid-cols-2 divide-x divide-white/[0.06]">
                        <Seat seat={tribunal.bank} currency={tribunal.currency} title="El Banco" money="Le deben" isMe={tribunal.bank?.userId === userId} />
                        <Seat seat={tribunal.defaulter} currency={tribunal.currency} title="Moroso oficial" money="Debe" isMe={tribunal.defaulter?.userId === userId} shame />
                    </div>
                ) : null}

                {debtors.length > 0 ? (
                    <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {debtors.map((person) => (
                            <li key={person.id} className="flex min-h-[3.75rem] items-center gap-3 py-2 pl-4 pr-2">
                                <Avatar src={person.avatarUrl} name={person.personName} size="sm" />
                                <p className="min-w-0 flex-1 text-sm text-gray-300">
                                    <span className="block truncate font-semibold text-white">{person.personName}</span>
                                    te debe <span className="tabular font-semibold text-emerald-300">{formatMoney(centsToAmount(person.cents), person.currency)}</span>
                                </p>
                                <button type="button" onClick={() => setReminder(person)} className="btn-ghost shrink-0" aria-label={`Recordárselo a ${person.personName}`}>
                                    <BellRing className="h-4 w-4" />
                                    Recordar
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}

                <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3">
                    <Link to={ROUTES.ROULETTE} className="btn-primary !px-3">
                        <Dices className="h-4 w-4" />
                        Ruleta
                    </Link>
                    <button type="button" onClick={onTicket} className="btn-secondary !px-3">
                        <Receipt className="h-4 w-4" />
                        Ticket del mes
                    </button>
                </div>
            </div>

            {reminder ? <ReminderSheet target={reminder} onClose={() => setReminder(null)} /> : null}
        </section>
    )
}

const Seat: React.FC<{
    seat: TribunalSeat | null
    currency: DebtCurrency
    title: string
    money: string
    isMe: boolean
    shame?: boolean
}> = ({ seat, currency, title, money, isMe, shame = false }) => {
    const Icon = shame ? Siren : Crown
    return (
        <div className="flex min-w-0 flex-col items-center px-3 pb-4 pt-6 text-center">
            <span className="relative">
                <Avatar src={seat?.profile?.avatar_url} name={seat?.profile?.display_name} size="lg" className={cn('ring-2', shame ? 'ring-red-400/60' : 'ring-amber-300/70')} />
                <span
                    className={cn(
                        'absolute left-1/2 top-0 grid h-7 w-7 -translate-x-1/2 -translate-y-[62%] place-items-center rounded-full border shadow-lg',
                        shame ? 'border-red-400/40 bg-surface-600 text-red-300' : '-rotate-6 border-amber-300/50 bg-surface-600 text-amber-300'
                    )}
                >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
            </span>
            <p className="mt-2.5 text-xs font-medium text-gray-400">{title}</p>
            <p className="w-full truncate text-[15px] font-bold text-white">{seat ? (isMe ? 'Tú' : firstNameOf(seat.profile?.display_name)) : 'Vacante'}</p>
            {seat ? (
                <p className="mt-0.5 text-xs text-gray-400">
                    {isMe ? (shame ? 'Debes' : 'Te deben') : money}{' '}
                    <span className={cn('tabular font-semibold', shame ? 'text-red-300' : 'text-emerald-300')}>{formatMoney(centsToAmount(seat.cents), currency)}</span>
                </p>
            ) : null}
        </div>
    )
}

import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Crown, Dices, Receipt, Siren } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { SectionHeader } from '@components/ui/PageHeader'
import { centsToAmount } from '@features/debts/split'
import { firstNameOf } from '@features/group-life/components/usePeople'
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
    const tribunal = useMemo(() => computeTribunal(debts), [debts])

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

                <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3">
                    <Link to={ROUTES.ROULETTE} className="btn-secondary !px-3">
                        <Dices className="h-4 w-4" />
                        Ruleta
                    </Link>
                    <button type="button" onClick={onTicket} className="btn-secondary !px-3">
                        <Receipt className="h-4 w-4" />
                        Ticket del mes
                    </button>
                </div>
            </div>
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
                        'absolute left-1/2 top-0 grid h-7 w-7 -translate-x-1/2 -translate-y-[62%] place-items-center rounded-full border',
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

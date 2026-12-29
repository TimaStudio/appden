import React from 'react'
import { BellRing } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { AnimatedNumber } from '@components/ui/AnimatedNumber'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import type { CounterpartBalance, MyBalance } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { cn, formatMoney } from '@lib/utils'
import type { DebtCurrency } from '@/types'

interface BalanceCardProps {
    balances: MyBalance[]
    isLoading?: boolean
    onSettle: (person: CounterpartBalance, currency: DebtCurrency) => void
    onRemind: (person: CounterpartBalance, currency: DebtCurrency) => void
}

const money = (cents: number, currency: string) => formatMoney(centsToAmount(cents), currency)
const firstName = (name: string | null | undefined) => name?.split(' ')[0] ?? 'Alguien'

/** What I owe or am owed: one big figure and one line per person, with the way to close it. */
export const BalanceCard: React.FC<BalanceCardProps> = ({ balances, isLoading = false, onSettle, onRemind }) => {
    const main = balances[0]
    const net = main?.netCents ?? 0
    const currency = main?.currency ?? 'EUR'
    const people = balances.flatMap((balance) => balance.people.map((person) => ({ person, currency: balance.currency })))

    return (
        <section aria-label="Tu balance">
            <p className="text-[15px] font-medium text-gray-400">{isLoading || net === 0 ? 'Tu balance' : net > 0 ? 'Te deben' : 'Debes'}</p>
            {isLoading ? (
                <Skeleton className="mt-2 h-14 w-52" />
            ) : (
                <p className={cn('tabular font-headline text-[clamp(3rem,17vw,5.5rem)] font-extrabold leading-none', net > 0 ? 'text-emerald-300' : net < 0 ? 'text-red-300' : 'text-white')}>
                    <AnimatedNumber value={centsToAmount(Math.abs(net))} format={(value) => formatMoney(value, currency)} />
                </p>
            )}
            {!isLoading && people.length === 0 ? <p className="mt-2 text-[15px] text-gray-400">Estás en paz con todo el grupo.</p> : null}
            {main && main.iOweCents > 0 && main.owedToMeCents > 0 ? (
                <p className="mt-2 text-[15px] text-gray-400">
                    Te deben {money(main.owedToMeCents, currency)} y tú debes {money(main.iOweCents, currency)}.
                </p>
            ) : null}

            {people.length > 0 ? (
                <ul className="mt-5 border-t border-white/[0.14]">
                    {people.map(({ person, currency: unit }) => (
                        <li key={`${person.personId}-${unit}`} className="flex min-h-[4rem] items-center gap-3 border-b border-white/[0.1]">
                            <Avatar src={person.profile?.avatar_url} name={person.profile?.display_name} size="sm" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] text-white">
                                    {person.netCents > 0 ? `${firstName(person.profile?.display_name)} te debe` : `Debes a ${firstName(person.profile?.display_name)}`}
                                </span>
                                <span className={cn('tabular block text-base font-bold', person.netCents > 0 ? 'text-emerald-300' : 'text-red-300')}>{money(Math.abs(person.netCents), unit)}</span>
                            </span>
                            {person.netCents > 0 ? (
                                <button type="button" onClick={() => onRemind(person, unit)} className="icon-btn text-white" aria-label={`Recordárselo a ${firstName(person.profile?.display_name)}`}>
                                    <BellRing className="h-5 w-5" />
                                </button>
                            ) : null}
                            <button type="button" onClick={() => onSettle(person, unit)} className="btn-secondary !px-4">
                                Saldar
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </section>
    )
}

import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ExpenseGroup } from '@features/debts/expenses'
import { remainingCents } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { ROUTES } from '@lib/constants'
import { cn, formatDate, formatMoney } from '@lib/utils'
import type { Debt } from '@/types'

interface ExpenseCardProps {
    expense: ExpenseGroup
    userId: string | null
    nameOf: (userId: string) => string
}

const joinNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`)

const sentence = (debt: Debt, userId: string | null, nameOf: (userId: string) => string) =>
    debt.creditor_id === userId
        ? `${nameOf(debt.debtor_id)} te debe`
        : debt.debtor_id === userId
          ? `Debes a ${nameOf(debt.creditor_id)}`
          : `${nameOf(debt.debtor_id)} debe a ${nameOf(debt.creditor_id)}`

/** A bill with everybody's part inside. A single debt goes straight to its page. */
export const ExpenseCard: React.FC<ExpenseCardProps> = ({ expense, userId, nameOf }) => {
    const [open, setOpen] = useState(false)
    const shared = !!expense.debts[0].expense
    const pending = expense.debts.reduce((sum, debt) => sum + remainingCents(debt), 0)
    const mine = expense.debts.reduce((sum, debt) => sum + (debt.creditor_id === userId ? remainingCents(debt) : debt.debtor_id === userId ? -remainingCents(debt) : 0), 0)
    const only = expense.debts.length === 1 ? expense.debts[0] : null
    const payers = expense.paidBy.map(nameOf)

    const body = (
        <>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-white">{expense.concept}</span>
                <span className="block truncate text-sm text-gray-400">
                    {shared
                        ? `${formatMoney(expense.total, expense.currency)} entre ${expense.people}. ${payers.length === 1 && payers[0] === 'Tú' ? 'Pagaste tú' : `${payers.length > 1 ? 'Pagaron' : 'Pagó'} ${joinNames(payers)}`}`
                        : sentence(expense.debts[0], userId, nameOf)}
                </span>
                <span className="block text-sm text-gray-500">{formatDate(expense.created_at)}</span>
            </span>
            <span className="shrink-0 text-right">
                {pending === 0 ? (
                    <span className="text-sm font-semibold text-gray-400">Saldado</span>
                ) : (
                    <>
                        <span className={cn('tabular block text-base font-bold', mine > 0 ? 'text-emerald-300' : mine < 0 ? 'text-red-300' : 'text-white')}>
                            {formatMoney(centsToAmount(mine === 0 ? pending : Math.abs(mine)), expense.currency)}
                        </span>
                        <span className="block text-sm text-gray-400">{mine > 0 ? 'te deben' : mine < 0 ? 'debes' : 'pendiente'}</span>
                    </>
                )}
            </span>
            {only ? <ChevronRight className="h-5 w-5 shrink-0 text-gray-500" /> : <ChevronDown className={cn('h-5 w-5 shrink-0 text-gray-500 transition-transform duration-200', open && 'rotate-180')} />}
        </>
    )
    const row = 'flex min-h-[5rem] w-full items-center gap-3 py-3 text-left'

    return (
        <li className="border-b border-white/[0.1] last:border-0">
            {only ? (
                <Link to={ROUTES.DEBT(only.id)} className={row}>
                    {body}
                </Link>
            ) : (
                <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className={row}>
                    {body}
                </button>
            )}
            {open && !only ? (
                <ul className="mb-3 rounded-xl bg-white/[0.05] px-3">
                    {expense.debts.map((debt) => (
                        <DebtLine key={debt.id} debt={debt} userId={userId} nameOf={nameOf} />
                    ))}
                </ul>
            ) : null}
        </li>
    )
}

const DebtLine: React.FC<{ debt: Debt; userId: string | null; nameOf: (userId: string) => string }> = ({ debt, userId, nameOf }) => {
    const left = remainingCents(debt)
    return (
        <li className="border-b border-white/[0.08] last:border-0">
            <Link to={ROUTES.DEBT(debt.id)} className="flex min-h-[3.25rem] items-center gap-2 text-[15px]">
                <span className="min-w-0 flex-1 truncate text-white">
                    {sentence(debt, userId, nameOf)}
                </span>
                <span className={cn('tabular font-semibold', left === 0 ? 'text-gray-400' : 'text-white')}>{left === 0 ? 'Saldado' : formatMoney(centsToAmount(left), debt.currency)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-500" />
            </Link>
        </li>
    )
}

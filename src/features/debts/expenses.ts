import type { Debt, DebtCurrency } from '@/types'

/** One bill as people remember it ("la cena"), whatever number of debts it left behind. */
export interface ExpenseGroup {
    id: string
    concept: string
    currency: DebtCurrency
    /** Whole bill; for a debt written by hand, its amount. */
    total: number
    people: number
    paidBy: string[]
    created_at: string
    chronicleId: string | null
    debts: Debt[]
}

/** Keeps the order of the list. Debts without expense stay on their own. */
export function groupExpenses(debts: Debt[]): ExpenseGroup[] {
    const groups = new Map<string, ExpenseGroup>()
    for (const debt of debts) {
        const key = debt.expense?.id ?? debt.id
        const group = groups.get(key)
        if (group) {
            group.debts.push(debt)
            continue
        }
        groups.set(key, {
            id: key,
            concept: debt.concept,
            currency: debt.currency,
            total: debt.expense?.total ?? debt.amount,
            people: debt.expense?.people ?? 2,
            paidBy: debt.expense?.paid_by ?? [debt.creditor_id],
            created_at: debt.created_at,
            chronicleId: debt.chronicle_id ?? null,
            debts: [debt],
        })
    }
    return Array.from(groups.values())
}

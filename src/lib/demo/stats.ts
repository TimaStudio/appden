import type { Debt, DebtPayment, GroupFinancialHealth, MonthlyDebtSummary } from '@/types'

const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100

/** Figures of the "Liquidación y estadísticas" panel for the demo group. */
export function computeMonthly(debts: Debt[], payments: DebtPayment[]): { summary: MonthlyDebtSummary; health: GroupFinancialHealth } {
    const month = new Date().toISOString().slice(0, 7)
    const open = debts.filter((debt) => debt.status !== 'paid')
    const pending = sum(open.map((debt) => debt.amount - debt.amount_paid))
    const total = sum(debts.map((debt) => debt.amount))
    const repaymentRatio = total > 0 ? sum(debts.map((debt) => debt.amount_paid)) / total : 1

    const byDebtor = new Map<string, number>()
    for (const debt of open) byDebtor.set(debt.debtor_id, (byDebtor.get(debt.debtor_id) ?? 0) + debt.amount - debt.amount_paid)
    const concentrationRatio = pending > 0 ? Math.max(...byDebtor.values()) / pending : 0
    const score = Math.round(Math.max(0, 100 - (1 - repaymentRatio) * 35 - concentrationRatio * 25))

    return {
        summary: {
            month,
            total_created: sum(debts.filter((debt) => debt.created_at.startsWith(month)).map((debt) => debt.amount)),
            total_paid: sum(payments.filter((payment) => payment.created_at.startsWith(month)).map((payment) => payment.amount)),
            pending_amount: pending,
            overdue_amount: 0,
            active_debts: open.length,
        },
        health: {
            score,
            status: score >= 85 ? 'excellent' : score >= 70 ? 'healthy' : score >= 45 ? 'warning' : 'critical',
            indicators: { overdueRatio: 0, repaymentRatio, concentrationRatio },
        },
    }
}

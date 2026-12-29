import { remainingCents } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import type { Debt } from '@/types'

/** Starting with = + - @ would run as a formula when the file is opened. */
const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const amount = (value: number) => value.toFixed(2).replace('.', ',')

/** Spreadsheet of every debt with names, ready for Excel in Spanish (semicolons and decimal comma). */
export function debtsToCsv(debts: Debt[]): string {
    const rows = debts.map((debt) => [
        debt.created_at.slice(0, 10),
        cell(debt.concept),
        cell(debt.debtor?.display_name ?? 'Alguien'),
        cell(debt.creditor?.display_name ?? 'Alguien'),
        amount(debt.amount),
        amount(centsToAmount(remainingCents(debt))),
        debt.currency,
        debt.expense ? amount(debt.expense.total) : '',
    ])
    return `\uFEFF${[['Fecha', 'Concepto', 'Debe', 'A quién', 'Importe', 'Pendiente', 'Moneda', 'Total del gasto'], ...rows].map((row) => row.join(';')).join('\r\n')}`
}

export function downloadText(filename: string, content: string, type: string): void {
    const url = URL.createObjectURL(new Blob([content], { type }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

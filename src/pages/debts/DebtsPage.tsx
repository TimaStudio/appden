import React, { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Download, Plus, Wallet } from 'lucide-react'
import { BalanceCard } from '@components/debts/BalanceCard'
import { DebtForm } from '@components/debts/DebtForm'
import { DebtSplitCalculator } from '@components/debts/DebtSplitCalculator'
import { ExpenseCard } from '@components/debts/ExpenseCard'
import { ConfirmDialog } from '@components/ui/ConfirmDialog'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { DebtCardSkeleton, ListSkeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader, SectionHeader } from '@components/ui/PageHeader'
import { Tabs } from '@components/ui/Tabs'
import { useToast } from '@components/ui/Toast'
import { computeMyBalances, type CounterpartBalance } from '@features/debts/balances'
import { groupExpenses } from '@features/debts/expenses'
import { debtsToCsv, downloadText } from '@features/debts/export'
import { centsToAmount, settleOpenDebts } from '@features/debts/split'
import { ReminderSheet, type ReminderTarget } from '@features/group-life/components/ReminderSheet'
import { TribunalPanel } from '@features/group-life/components/TribunalPanel'
import { dayKey } from '@features/group-life/day'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { errorText, formatMoney } from '@lib/utils'
import { debtsService } from '@services/debts.service'
import { groupsService } from '@services/groups.service'
import type { DebtCurrency } from '@/types'

const TicketSheet = React.lazy(() => import('@features/visuals/ticket/TicketSheet').then((module) => ({ default: module.TicketSheet })))

type Filter = 'open' | 'mine' | 'paid'

const DebtsPage: React.FC = () => {
    const { userId } = useAuth()
    const { groupId, hasGroup, activeGroup } = useActiveGroup()
    const queryClient = useQueryClient()
    const toast = useToast()
    // Which dialog is open lives in the address: the "+" menu and the search palette can ask for one.
    const [params, setParams] = useSearchParams()
    const [filter, setFilter] = useState<Filter>('open')
    const [settling, setSettling] = useState<{ person: CounterpartBalance; currency: DebtCurrency } | null>(null)
    const [reminder, setReminder] = useState<ReminderTarget | null>(null)
    const open = (key: 'nueva' | 'gasto' | 'ticket') => setParams({ [key]: '1' }, { replace: true })
    const close = () => setParams({}, { replace: true })

    const { data: debts, isLoading, error, refetch } = useQuery({
        queryKey: ['debts', groupId],
        queryFn: () => debtsService.getDebts(groupId!),
        enabled: !!groupId,
    })
    const { data: members } = useQuery({
        queryKey: ['members', groupId],
        queryFn: () => groupsService.getGroupMembers(groupId!),
        enabled: !!groupId,
    })

    const names = useMemo(() => {
        const map = new Map<string, string>()
        for (const debt of debts ?? []) for (const person of [debt.creditor, debt.debtor]) if (person) map.set(person.id, person.display_name)
        for (const member of members ?? []) if (member.profile) map.set(member.user_id, member.profile.display_name)
        return map
    }, [debts, members])
    const nameOf = (id: string) => (id === userId ? 'Tú' : names.get(id)?.split(' ')[0] ?? 'Alguien')

    const expenses = useMemo(() => {
        const all = groupExpenses(debts ?? [])
        const isOpen = (expense: (typeof all)[number]) => expense.debts.some((debt) => debt.status !== 'paid')
        const isMine = (expense: (typeof all)[number]) => expense.debts.some((debt) => debt.status !== 'paid' && (debt.debtor_id === userId || debt.creditor_id === userId))
        return { open: all.filter(isOpen), mine: all.filter(isMine), paid: all.filter((expense) => !isOpen(expense)) }
    }, [debts, userId])
    const visible = expenses[filter]

    // Same list as the rows below: the balance can never disagree with what is shown.
    const balances = useMemo(() => computeMyBalances(debts ?? [], userId), [debts, userId])
    const transfers = useMemo(
        () => settleOpenDebts((debts ?? []).filter((debt) => debt.status !== 'paid')).flatMap((bucket) => bucket.transfers.map((transfer) => ({ ...transfer, currency: bucket.currency }))),
        [debts]
    )

    const remind = (person: CounterpartBalance, currency: DebtCurrency) => {
        const theirs = (debts ?? [])
            .filter((debt) => debt.creditor_id === userId && debt.debtor_id === person.personId && debt.currency === currency && debt.status !== 'paid')
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
        setReminder({
            personName: person.profile?.display_name ?? 'Alguien',
            cents: person.netCents,
            currency,
            concept: theirs.length === 1 ? theirs[0].concept : null,
            since: theirs[0]?.created_at ?? null,
        })
    }

    const settle = useMutation({
        mutationFn: async ({ person, currency }: { person: CounterpartBalance; currency: DebtCurrency }) => {
            const between = (debts ?? []).filter(
                (debt) =>
                    debt.status !== 'paid' &&
                    debt.currency === currency &&
                    ((debt.creditor_id === userId && debt.debtor_id === person.personId) || (debt.debtor_id === userId && debt.creditor_id === person.personId))
            )
            for (const debt of between) await debtsService.markAsPaid(debt, userId!)
        },
        onSuccess: () => toast.success('Cuentas saldadas'),
        onError: (err) => toast.error('No se pudo saldar todo', errorText(err)),
        onSettled: () => {
            setSettling(null)
            void queryClient.invalidateQueries({ queryKey: ['debts', groupId] })
            void queryClient.invalidateQueries({ queryKey: ['debts-summary', groupId] })
        },
    })

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader
                title="Cuentas"
                actions={
                    <button type="button" onClick={() => open('gasto')} className="btn-primary !px-4" disabled={!hasGroup}>
                        <Plus className="h-4 w-4" />
                        Apuntar gasto
                    </button>
                }
            />

            {!hasGroup ? (
                <EmptyState icon={<Wallet className="h-6 w-6" />} title="Hace falta un grupo" description="Las cuentas se llevan dentro de un grupo. Elige uno arriba o crea uno nuevo." />
            ) : error ? (
                <ErrorNotice title="No pudimos cargar las cuentas" error={error} onRetry={() => void refetch()} />
            ) : (
                <>
                    <BalanceCard balances={balances} isLoading={isLoading} onSettle={(person, currency) => setSettling({ person, currency })} onRemind={remind} />

                    <section>
                        <Tabs
                            active={filter}
                            onChange={(value) => setFilter(value as Filter)}
                            items={[
                                { label: 'Pendientes', value: 'open', badge: expenses.open.length || undefined },
                                { label: 'Conmigo', value: 'mine', badge: expenses.mine.length || undefined },
                                { label: 'Saldados', value: 'paid' },
                            ]}
                        />
                        {isLoading ? (
                            <div className="mt-3">
                                <ListSkeleton count={3} item={<DebtCardSkeleton />} />
                            </div>
                        ) : visible.length > 0 ? (
                            <ul>
                                {visible.map((expense) => (
                                    <ExpenseCard key={expense.id} expense={expense} userId={userId} nameOf={nameOf} />
                                ))}
                            </ul>
                        ) : (
                            <EmptyState
                                className="mt-4"
                                compact
                                title={(debts ?? []).length === 0 ? 'Aún no hay gastos' : filter === 'paid' ? 'Todavía no se ha saldado nada' : 'No queda nada pendiente'}
                                description={(debts ?? []).length === 0 ? 'Apunta quién pagó y cuánto. La app reparte y dice quién debe a quién.' : undefined}
                                action={
                                    (debts ?? []).length === 0 ? (
                                        <button type="button" onClick={() => open('gasto')} className="btn-primary">
                                            Apuntar el primero
                                        </button>
                                    ) : undefined
                                }
                            />
                        )}
                    </section>

                    {transfers.length > 0 ? (
                        <section>
                            <SectionHeader title="Para quedar todos en paz" description={transfers.length === 1 ? 'Basta con un pago.' : `Con ${transfers.length} pagos se cierra todo el grupo.`} />
                            <ul className="rounded-xl bg-white/[0.05] px-4">
                                {transfers.map((transfer) => (
                                    <li key={`${transfer.fromId}-${transfer.toId}-${transfer.currency}`} className="flex min-h-[3.25rem] items-center gap-2 border-b border-white/[0.08] text-[15px] text-white last:border-0">
                                        <span className="truncate">{nameOf(transfer.fromId)}</span>
                                        <ArrowRight className="h-4 w-4 shrink-0 text-gray-400" aria-label="paga a" />
                                        <span className="min-w-0 flex-1 truncate">{nameOf(transfer.toId)}</span>
                                        <span className="tabular shrink-0 font-bold">{formatMoney(centsToAmount(transfer.cents), transfer.currency)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}

                    {debts && debts.length > 0 ? <TribunalPanel debts={debts} onTicket={() => open('ticket')} /> : null}

                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => open('nueva')} className="btn-secondary">
                            Apuntar una deuda suelta
                        </button>
                        {debts && debts.length > 0 ? (
                            <button type="button" onClick={() => downloadText(`cuentas-${dayKey()}.csv`, debtsToCsv(debts), 'text/csv;charset=utf-8')} className="btn-ghost">
                                <Download className="h-4 w-4" />
                                Descargar en Excel
                            </button>
                        ) : null}
                    </div>
                </>
            )}

            {params.get('ticket') === '1' && activeGroup ? (
                <React.Suspense fallback={null}>
                    <TicketSheet open onClose={close} />
                </React.Suspense>
            ) : null}
            {params.get('nueva') === '1' && hasGroup ? <DebtForm onClose={close} /> : null}
            {params.get('gasto') === '1' && hasGroup ? <DebtSplitCalculator chronicleId={params.get('cronica')} onClose={close} /> : null}
            {reminder ? <ReminderSheet target={reminder} onClose={() => setReminder(null)} /> : null}
            <ConfirmDialog
                isOpen={!!settling}
                variant="default"
                title={`¿Todo saldado con ${settling?.person.profile?.display_name?.split(' ')[0] ?? 'esta persona'}?`}
                description={
                    settling
                        ? `${settling.person.netCents > 0 ? 'Te ha pagado' : 'Le has pagado'} ${formatMoney(centsToAmount(Math.abs(settling.person.netCents)), settling.currency)}. ${settling.person.openDebts === 1 ? 'La deuda pendiente entre vosotros quedará saldada.' : `Las ${settling.person.openDebts} deudas pendientes entre vosotros quedarán saldadas.`}`
                        : ''
                }
                confirmLabel="Sí, saldado"
                isLoading={settle.isPending}
                onCancel={() => setSettling(null)}
                onConfirm={() => settling && settle.mutate(settling)}
            />
        </div>
    )
}

export default DebtsPage

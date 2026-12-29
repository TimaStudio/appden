import React, { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { BellRing, CheckCircle, PlusCircle } from 'lucide-react'
import { debtsService } from '@services/debts.service'
import { useAuth } from '@hooks/useAuth'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useToast } from '@components/ui/Toast'
import { Avatar } from '@components/common/Avatar'
import { ReminderSheet } from '@features/group-life/components/ReminderSheet'
import { ConfirmDialog } from '@components/ui/ConfirmDialog'
import { formatMoney, formatDate, formatRelative, getDebtProgress } from '@lib/utils'
import { DEBT_STATUS_LABELS, ROUTES } from '@lib/constants'
import { EmptyState } from '@components/ui/EmptyState'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { paymentSchema, type PaymentFormData } from '@lib/validators'

const DebtDetailPage: React.FC = () => {
    const { debtId } = useParams<{ debtId: string }>()
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const { success, warning, error: toastError } = useToast()
    const queryClient = useQueryClient()
    const [showPaymentForm, setShowPaymentForm] = useState(false)
    const [showMarkPaid, setShowMarkPaid] = useState(false)
    const [showReminder, setShowReminder] = useState(false)
    const [receiptFile, setReceiptFile] = useState<File | null>(null)

    const { data: debt, isLoading } = useQuery({
        queryKey: ['debt', debtId],
        queryFn: () => debtsService.getDebt(debtId!),
        enabled: !!debtId,
    })

    const { register, handleSubmit, reset, formState: { errors } } = useForm<PaymentFormData>({
        resolver: zodResolver(paymentSchema),
    })

    const { mutate: registerPayment, isPending: isPaymentPending } = useMutation({
        mutationFn: (data: PaymentFormData) =>
            debtsService.registerPayment(debt!, userId!, { amount: data.amount, note: data.note || null, receiptFile }),
        onSuccess: (result) => {
            if (result.receiptFailed) warning('Pago registrado sin justificante', 'No se pudo subir la imagen.')
            void queryClient.invalidateQueries({ queryKey: ['debt', debtId] })
            void queryClient.invalidateQueries({ queryKey: ['debts', groupId] })
            void queryClient.invalidateQueries({ queryKey: ['debts-summary', groupId] })
            success('Pago registrado', 'El progreso se ha actualizado.')
            setShowPaymentForm(false)
            setReceiptFile(null)
            reset()
        },
        onError: (err) => toastError('No se pudo guardar el pago', err instanceof Error ? err.message : undefined),
    })

    const { mutate: markAsPaid, isPending: isMarkingPaid } = useMutation({
        mutationFn: () => debtsService.markAsPaid(debt!, userId!),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['debt', debtId] })
            void queryClient.invalidateQueries({ queryKey: ['debts', groupId] })
            void queryClient.invalidateQueries({ queryKey: ['debts-summary', groupId] })
            success('Deuda saldada', 'Marcada como completamente pagada.')
            setShowMarkPaid(false)
        },
        onError: (err) => toastError('No se pudo guardar el pago', err instanceof Error ? err.message : undefined),
    })

    if (isLoading) {
        return (
            <div className="page-shell" role="status" aria-label="Cargando la deuda">
                <Skeleton className="h-56 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
            </div>
        )
    }

    if (!debt) {
        return (
            <div className="page-shell">
                <PageHeader back={ROUTES.DEBTS} title="Deuda" />
                <EmptyState title="Esta deuda ya no existe" description="Puede que alguien la haya borrado." />
            </div>
        )
    }

    const progress = getDebtProgress(debt.amount, debt.amount_paid)
    const isPaid = debt.status === 'paid'
    const canRegisterPayment = userId === debt.debtor_id && !isPaid

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader back={ROUTES.DEBTS} title={debt.concept} description={formatDate(debt.created_at)} />

            {/* Debt header */}
            <div className="card p-5 space-y-4">
                <div className="flex items-start justify-end">
                    <span className={`badge ${debt.status === 'paid' ? 'badge-green' : debt.status === 'partial' ? 'badge-amber' : 'badge-red'}`}>
                        {DEBT_STATUS_LABELS[debt.status]}
                    </span>
                </div>

                {/* Amount, from the viewer's perspective */}
                <div>
                    <p className="text-sm text-gray-400">
                        {debt.debtor_id === userId
                            ? `Le debes a ${debt.creditor?.display_name ?? 'alguien'}`
                            : debt.creditor_id === userId
                              ? `${debt.debtor?.display_name ?? 'Alguien'} te debe`
                              : `${debt.debtor?.display_name ?? '?'} le debe a ${debt.creditor?.display_name ?? '?'}`}
                    </p>
                    <p
                        className={`mt-0.5 font-headline text-4xl font-extrabold tabular ${
                            debt.status === 'paid' ? 'text-gray-400' : debt.debtor_id === userId ? 'text-red-300' : debt.creditor_id === userId ? 'text-emerald-300' : 'text-white'
                        }`}
                    >
                        {formatMoney(debt.status === 'paid' ? debt.amount : Math.max(debt.amount - debt.amount_paid, 0), debt.currency)}
                    </p>
                    {debt.amount_paid > 0 && debt.status !== 'paid' ? (
                        <p className="mt-0.5 text-sm text-gray-500">de {formatMoney(debt.amount, debt.currency)} en total</p>
                    ) : null}
                </div>

                {/* Progress */}
                {debt.amount_paid > 0 && (
                    <div>
                        <div className="progress-bar h-2">
                            <div className="progress-fill" style={{ width: `${progress}%` }} />
                        </div>
                        <div className="mt-1 flex justify-between text-xs text-gray-400">
                            <span>Pagado: {formatMoney(debt.amount_paid, debt.currency)}</span>
                            <span>{progress}%</span>
                        </div>
                    </div>
                )}

                {/* Parties */}
                <div className="grid grid-cols-[1fr,auto,1fr] items-center gap-3 border-t border-white/[0.06] pt-4">
                    <div className="flex min-w-0 items-center gap-2">
                        <Avatar src={debt.debtor?.avatar_url} name={debt.debtor?.display_name} size="sm" />
                        <div className="min-w-0">
                            <p className="text-xs text-gray-500">Debe</p>
                            <p className="truncate text-sm font-medium text-white">{debt.debtor_id === userId ? 'Tú' : debt.debtor?.display_name}</p>
                        </div>
                    </div>
                    <span className="text-gray-600">→</span>
                    <div className="flex min-w-0 items-center justify-end gap-2">
                        <div className="min-w-0 text-right">
                            <p className="text-xs text-gray-500">Cobra</p>
                            <p className="truncate text-sm font-medium text-white">{debt.creditor_id === userId ? 'Tú' : debt.creditor?.display_name}</p>
                        </div>
                        <Avatar src={debt.creditor?.avatar_url} name={debt.creditor?.display_name} size="sm" />
                    </div>
                </div>
            </div>

            {/* Actions */}
            {!isPaid && (
                <div className="flex flex-wrap gap-2">
                    {canRegisterPayment && (
                        <button onClick={() => setShowPaymentForm((p) => !p)} className="btn-secondary flex-1">
                            <PlusCircle className="w-4 h-4" />
                            Registrar pago
                        </button>
                    )}
                    {userId === debt.creditor_id && (
                        <button onClick={() => setShowReminder(true)} className="btn-secondary flex-1">
                            <BellRing className="w-4 h-4" />
                            Recordar
                        </button>
                    )}
                    {(userId === debt.creditor_id || userId === debt.debtor_id) && (
                        <button onClick={() => setShowMarkPaid(true)} className="btn-primary flex-1">
                            <CheckCircle className="w-4 h-4" />
                            Marcar como pagada
                        </button>
                    )}
                </div>
            )}

            {showReminder ? <ReminderSheet debt={debt} onClose={() => setShowReminder(false)} /> : null}

            {/* Payment form */}
            {showPaymentForm && (
                <form onSubmit={handleSubmit((d) => registerPayment(d))} className="card p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-white">Registrar pago parcial</h3>
                    <div>
                        <label className="label" htmlFor="pay-amount">Importe</label>
                        <input
                            id="pay-amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={debt.amount - debt.amount_paid}
                            className={`input ${errors.amount ? 'border-red-500' : ''}`}
                            placeholder={`Hasta ${formatMoney(debt.amount - debt.amount_paid, debt.currency)}`}
                            {...register('amount', { valueAsNumber: true })}
                        />
                        {errors.amount && <p className="text-xs text-red-400 mt-1">{errors.amount.message}</p>}
                    </div>
                    <div>
                        <label className="label" htmlFor="pay-note">Nota (opcional)</label>
                        <input id="pay-note" type="text" className="input" placeholder="Ej: Bizum" {...register('note')} />
                    </div>
                    <div>
                        <label className="label" htmlFor="pay-receipt">Ticket o foto (opcional)</label>
                        <input
                            id="pay-receipt"
                            type="file"
                            accept="image/*,application/pdf"
                            className="input"
                            onChange={(event) => setReceiptFile(event.target.files?.[0] ?? null)}
                        />
                    </div>
                    <button type="submit" disabled={isPaymentPending} className="btn-primary w-full py-2.5">
                        {isPaymentPending ? 'Guardando…' : 'Confirmar pago'}
                    </button>
                </form>
            )}

            {/* Payment history */}
            {debt.payments && debt.payments.length > 0 && (
                <section>
                    <h2 className="section-title mb-3">Pagos</h2>
                    <div className="space-y-2">
                        {debt.payments.map((p) => (
                            <div key={p.id} className="card p-3 flex items-center gap-3">
                                <Avatar src={p.payer?.avatar_url} name={p.payer?.display_name} size="xs" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm text-white font-medium">{formatMoney(p.amount, debt.currency)}</p>
                                    {p.note && <p className="text-xs text-gray-400">{p.note}</p>}
                                    {p.receipt_url ? (
                                        <a
                                            href={p.receipt_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-xs text-brand-300 hover:text-brand-200"
                                        >
                                            Ver ticket
                                        </a>
                                    ) : null}
                                </div>
                                <span className="text-xs text-gray-500">{formatRelative(p.created_at)}</span>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Confirm mark as paid */}
            <ConfirmDialog
                isOpen={showMarkPaid}
                title="Marcar como pagada"
                description={`¿Confirmas que la deuda de ${formatMoney(debt.amount, debt.currency)} ha sido saldada por completo?`}
                confirmLabel="Sí, marcar como pagada"
                variant="default"
                isLoading={isMarkingPaid}
                onConfirm={() => markAsPaid()}
                onCancel={() => setShowMarkPaid(false)}
            />
        </div>
    )
}

export default DebtDetailPage

import React, { useMemo, useState } from 'react'
import { differenceInCalendarDays } from 'date-fns'
import { Copy, MessageCircle, RefreshCw } from 'lucide-react'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { remainingCents } from '@features/debts/balances'
import { centsToAmount } from '@features/debts/split'
import { firstNameOf } from '@features/group-life/components/usePeople'
import { haptic } from '@lib/feedback'
import { buildWhatsAppUrl, formatMoney } from '@lib/utils'
import type { Debt, DebtCurrency } from '@/types'

export interface ReminderTarget {
    personName: string
    cents: number
    currency: DebtCurrency
    /** What the money was for; leave it out when it comes from several debts. */
    concept?: string | null
    /** ISO date of the oldest debt. */
    since?: string | null
}

type ReminderSheetProps = { onClose: () => void } & ({ debt: Debt } | { target: ReminderTarget })

interface Facts {
    name: string
    amount: string
    /** "de «Cena»" or "" */
    about: string
    /** "hace 12 días" */
    ago: string
    days: number
}

const TEMPLATES: Array<(facts: Facts) => string> = [
    ({ name, amount, about, ago }) => `Hola, ${name}. No es por nada, pero ${ago} se fueron ${amount}${about} y todavía no han vuelto a casa. Estoy empezando a preocuparme.`,
    ({ name, amount, about }) => `${name}, he estado pensando en ti. Y en mis ${amount}${about}. Sobre todo en mis ${amount}.`,
    ({ name, amount, about }) => `Querido diario: hoy ${name} tampoco me ha pagado los ${amount}${about}. Mañana será otro día.`,
    ({ name, amount, about, days }) =>
        days > 1
            ? `${name}, tus ${amount}${about} cumplen hoy ${days} días. ¿Les hacemos tarta o me haces un Bizum?`
            : `${name}, tus ${amount}${about} son recién nacidos. Podemos evitar que cumplan años.`,
    ({ name, amount, about }) => `Tranquilidad, ${name}, sin prisa con los ${amount}${about}. Yo solo miro el móvil cada cuatro minutos por costumbre.`,
    ({ name, amount, about }) => `Aviso del Tribunal de Deudas: ${name}, constan ${amount}${about} a tu nombre. La pena es un Bizum. Se admite recurso en forma de cañas.`,
    ({ name, amount, about, ago }) => `${name}, ¿te acuerdas de lo bien que lo pasamos ${ago}? Yo sí. Me costó ${amount}${about}.`,
    ({ name, amount, about }) => `Hola, ${name}, soy tu conciencia. Te escribo desde otro número por lo de los ${amount}${about}.`,
]

function factsOf(target: ReminderTarget): Facts {
    const days = target.since ? Math.max(0, differenceInCalendarDays(new Date(), new Date(target.since))) : 0
    return {
        name: firstNameOf(target.personName),
        amount: formatMoney(centsToAmount(target.cents), target.currency),
        about: target.concept?.trim() ? ` de «${target.concept.trim()}»` : '',
        ago: days === 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`,
        days,
    }
}

/** Passive-aggressive reminder, ready to paste. Nothing is sent or saved by the app. */
export const ReminderSheet: React.FC<ReminderSheetProps> = (props) => {
    const { onClose } = props
    const { success, error: toastError } = useToast()
    const debt = 'debt' in props ? props.debt : null
    const given = 'target' in props ? props.target : null
    const [index, setIndex] = useState(() => Math.floor(Math.random() * TEMPLATES.length))

    const facts = useMemo(
        () =>
            factsOf(
                given ?? {
                    personName: debt?.debtor?.display_name ?? '',
                    cents: debt ? remainingCents(debt) : 0,
                    currency: debt?.currency ?? 'EUR',
                    concept: debt?.concept,
                    since: debt?.created_at,
                }
            ),
        [debt, given]
    )
    const message = TEMPLATES[index](facts)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(message)
            haptic()
            success('Mensaje copiado', 'Pégalo en el chat y hazte el despistado.')
        } catch {
            toastError('No se pudo copiar', 'Mantén pulsado el mensaje para copiarlo a mano.')
        }
    }

    return (
        <Modal
            open
            onClose={onClose}
            size="sm"
            title={`Recordárselo a ${facts.name}`}
            description={`Te debe ${facts.amount}. Con cariño, pero te los debe.`}
            footer={
                <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => void copy()} className="btn-secondary">
                        <Copy className="h-4 w-4" />
                        Copiar
                    </button>
                    <a href={buildWhatsAppUrl(message)} target="_blank" rel="noopener noreferrer" className="btn-primary">
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp
                    </a>
                </div>
            }
        >
            <p
                aria-live="polite"
                className="min-h-[8rem] select-text rounded-2xl rounded-br-md border border-brand-500/25 bg-brand-500/12 px-4 py-3.5 text-[15px] leading-relaxed text-white"
            >
                {message}
            </p>
            <button type="button" onClick={() => setIndex((value) => (value + 1) % TEMPLATES.length)} className="btn-ghost -ml-3 mt-2">
                <RefreshCw className="h-4 w-4" />
                Otro mensaje
            </button>
        </Modal>
    )
}

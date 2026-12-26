import { storageNamespace } from '@lib/demo/flag'
import React, { useEffect, useState } from 'react'
import { BellRing, Share, X } from 'lucide-react'
import { useToast } from '@components/ui/Toast'
import { pushService, type PushStatus } from '@services/push.service'

const DISMISSED_KEY = `${storageNamespace}:push-card-dismissed`

/**
 * Turns push notifications on or off for this device. With `dismissible` it is the
 * invitation shown on the home screen until the user answers or closes it.
 */
export const PushCard: React.FC<{ dismissible?: boolean }> = ({ dismissible = false }) => {
    const toast = useToast()
    const [status, setStatus] = useState<PushStatus | null>(null)
    const [busy, setBusy] = useState(false)
    const [dismissed, setDismissed] = useState(() => dismissible && localStorage.getItem(DISMISSED_KEY) === '1')

    useEffect(() => {
        pushService.prepare()
        void pushService.status().then(setStatus)
    }, [])

    if (!status || dismissed) return null
    // The home screen only invites; it never nags about what cannot be changed there.
    if (dismissible && status !== 'off' && status !== 'needs-install') return null

    const run = async (action: () => Promise<void>) => {
        setBusy(true)
        try {
            await action()
        } catch (error) {
            toast.error('No se pudo completar', error instanceof Error ? error.message : undefined)
        } finally {
            setBusy(false)
        }
    }

    const enable = () =>
        run(async () => {
            const next = await pushService.enable()
            setStatus(next)
            if (next === 'on') toast.success('Avisos activados', 'Te avisaremos en este dispositivo.')
        })

    const test = () =>
        run(async () => {
            const delivered = await pushService.test()
            if (delivered > 0) toast.success('Aviso de prueba enviado')
            else toast.warning('No se pudo entregar', 'Desactiva los avisos y vuelve a activarlos.')
        })

    const disable = () =>
        run(async () => {
            await pushService.disable()
            setStatus('off')
        })

    const text: Record<PushStatus, { title: string; detail: string }> = {
        off: { title: 'Activa los avisos en este dispositivo', detail: 'Canciones nuevas, deudas y publicaciones, al momento.' },
        on: { title: 'Avisos activados', detail: 'Este dispositivo recibe canciones nuevas, deudas y publicaciones.' },
        'needs-install': {
            title: 'Para recibir avisos, instala la app',
            detail: 'En Safari toca Compartir, «Añadir a pantalla de inicio», y ábrela desde su icono.',
        },
        denied: { title: 'Avisos bloqueados', detail: 'Actívalos en Ajustes del teléfono, en Notificaciones, The Appden.' },
        unsupported: { title: 'Este navegador no admite avisos', detail: 'En iPhone hace falta iOS 16.4 o posterior.' },
    }

    return (
        <section className="card flex items-start gap-3 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-400/15 text-brand-200">
                {status === 'needs-install' ? <Share className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-white">{text[status].title}</p>
                <p className="text-[13px] text-gray-400">{text[status].detail}</p>
                {status === 'off' ? (
                    <button type="button" onClick={() => void enable()} disabled={busy} className="btn-primary mt-3">
                        Activar avisos
                    </button>
                ) : null}
                {status === 'on' ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void test()} disabled={busy} className="btn-secondary">
                            Enviar prueba
                        </button>
                        <button type="button" onClick={() => void disable()} disabled={busy} className="btn-ghost">
                            Desactivar
                        </button>
                    </div>
                ) : null}
            </div>
            {dismissible ? (
                <button
                    type="button"
                    onClick={() => {
                        localStorage.setItem(DISMISSED_KEY, '1')
                        setDismissed(true)
                    }}
                    className="icon-btn -mr-2 -mt-2 text-gray-500"
                    aria-label="Ocultar"
                >
                    <X className="h-4 w-4" />
                </button>
            ) : null}
        </section>
    )
}

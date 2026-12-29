import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { KIND_LABELS, TITLE_MAX, type Chronicle, type ChronicleKind } from '@features/chronicles/types'
import { dayKey } from '@features/group-life/day'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { errorText } from '@lib/utils'
import { chroniclesService } from '@services/chronicles.service'

interface ChronicleFormProps {
    /** Edits this story; without it, opens a new one. */
    chronicle?: Chronicle
    onClose: () => void
    onSaved?: (id: string) => void
}

export const ChronicleForm: React.FC<ChronicleFormProps> = ({ chronicle, onClose, onSaved }) => {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const queryClient = useQueryClient()
    const toast = useToast()
    const [title, setTitle] = useState(chronicle?.title ?? '')
    const [kind, setKind] = useState<ChronicleKind>(chronicle?.kind ?? 'viaje')
    const [place, setPlace] = useState(chronicle?.place ?? '')
    const [startsOn, setStartsOn] = useState(chronicle?.starts_on ?? dayKey())
    const [endsOn, setEndsOn] = useState(chronicle?.ends_on ?? '')
    const [touched, setTouched] = useState(false)

    const titleError = title.trim() ? null : 'Ponle un título.'
    const dateError = !startsOn ? 'Elige cuándo empezó.' : endsOn && endsOn < startsOn ? 'El final no puede ser antes que el principio.' : null

    const save = useMutation({
        mutationFn: async () => {
            const input = { title, kind, place, startsOn, endsOn: endsOn || null }
            if (!chronicle) return chroniclesService.create(groupId!, userId!, input)
            await chroniclesService.update(chronicle.id, input)
            return chronicle.id
        },
        onSuccess: (id) => {
            void queryClient.invalidateQueries({ queryKey: ['chronicles'] })
            void queryClient.invalidateQueries({ queryKey: ['chronicle', id] })
            onClose()
            onSaved?.(id)
        },
        onError: (error) => toast.error('No se pudo guardar la crónica', errorText(error)),
    })

    const submit = (event: React.FormEvent) => {
        event.preventDefault()
        setTouched(true)
        if (!titleError && !dateError) save.mutate()
    }

    return (
        <Modal
            open
            onClose={onClose}
            title={chronicle ? 'Editar la crónica' : 'Nueva crónica'}
            footer={
                <button type="submit" form="chronicle-form" disabled={save.isPending} className="btn-primary w-full !min-h-[3rem]">
                    {save.isPending ? 'Guardando…' : chronicle ? 'Guardar' : 'Empezar la crónica'}
                </button>
            }
        >
            <form id="chronicle-form" onSubmit={submit} className="space-y-5" noValidate>
                <div>
                    <label className="label" htmlFor="chronicle-title">
                        Título
                    </label>
                    <input
                        id="chronicle-title"
                        className="input"
                        value={title}
                        maxLength={TITLE_MAX}
                        placeholder="Tres días sin cobertura"
                        aria-invalid={touched && !!titleError}
                        aria-describedby={touched && titleError ? 'chronicle-title-error' : undefined}
                        onChange={(event) => setTitle(event.target.value)}
                    />
                    {touched && titleError ? (
                        <p id="chronicle-title-error" className="field-error">
                            {titleError}
                        </p>
                    ) : null}
                </div>
                <fieldset>
                    <legend className="label">Qué fue</legend>
                    <div className="flex flex-wrap gap-2">
                        {(Object.keys(KIND_LABELS) as ChronicleKind[]).map((value) => (
                            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className="chip">
                                {KIND_LABELS[value]}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <div>
                    <label className="label" htmlFor="chronicle-place">
                        Dónde <span className="font-normal text-gray-500">(opcional)</span>
                    </label>
                    <input id="chronicle-place" className="input" value={place} maxLength={80} placeholder="Cabo de Gata" onChange={(event) => setPlace(event.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                        <label className="label" htmlFor="chronicle-from">
                            Desde
                        </label>
                        <input id="chronicle-from" type="date" className="input" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
                    </div>
                    <div className="min-w-0">
                        <label className="label" htmlFor="chronicle-to">
                            Hasta <span className="font-normal text-gray-500">(opcional)</span>
                        </label>
                        <input id="chronicle-to" type="date" className="input" value={endsOn} min={startsOn} onChange={(event) => setEndsOn(event.target.value)} />
                    </div>
                </div>
                {touched && dateError ? <p className="field-error">{dateError}</p> : null}
            </form>
        </Modal>
    )
}

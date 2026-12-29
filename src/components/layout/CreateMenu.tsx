import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, MessageCircle, Plus, Upload, UserPlus, Wallet } from 'lucide-react'
import { ActionSheet } from '@components/ui/ActionSheet'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { ROUTES } from '@lib/constants'

/** One place to add anything, so no page needs a row of shortcuts. */
export const CreateMenu: React.FC = () => {
    const navigate = useNavigate()
    const { activeGroup, hasGroup } = useActiveGroup()
    const [open, setOpen] = useState(false)

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="icon-btn text-white" aria-label="Añadir" aria-haspopup="dialog">
                <Plus className="h-6 w-6" />
            </button>
            <ActionSheet
                open={open}
                onClose={() => setOpen(false)}
                title="Añadir"
                items={[
                    { label: 'Subir una canción', icon: Upload, disabled: !hasGroup, onSelect: () => navigate(`${ROUTES.MUSIC}?subir=1`) },
                    { label: 'Apuntar un gasto', icon: Wallet, disabled: !hasGroup, onSelect: () => navigate(`${ROUTES.DEBTS}?gasto=1`) },
                    { label: 'Empezar una crónica', icon: BookOpen, disabled: !hasGroup, onSelect: () => navigate(`${ROUTES.CHRONICLES}?nueva=1`) },
                    { label: 'Escribir en el tablón', icon: MessageCircle, onSelect: () => navigate(`${ROUTES.SOCIAL}?publicar=1`) },
                    {
                        label: 'Invitar a alguien',
                        icon: UserPlus,
                        onSelect: () => navigate(activeGroup ? `${ROUTES.GROUP(activeGroup.id)}?invitar=1` : ROUTES.GROUPS),
                    },
                ]}
            />
        </>
    )
}

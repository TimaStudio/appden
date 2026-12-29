import React from 'react'
import { Crown, Siren } from 'lucide-react'
import { titleOf, type TribunalTitle } from '@features/group-life/insights'
import { useTribunal } from '@features/group-life/hooks'
import { cn } from '@lib/utils'

const TITLES: Record<TribunalTitle, { label: string; hint: string; icon: typeof Crown; tone: string }> = {
    bank: { label: 'El Banco', hint: 'El Banco: es a quien más le deben', icon: Crown, tone: 'badge bg-white/[0.08] text-white' },
    defaulter: { label: 'Moroso oficial', hint: 'Moroso oficial: es quien más debe', icon: Siren, tone: 'badge-red' },
}

/** Title someone holds in the debts tribunal. Reads what is already loaded; renders nothing without a title. */
export const TitleBadge: React.FC<{ userId: string | null | undefined; compact?: boolean; className?: string }> = ({
    userId,
    compact = false,
    className,
}) => {
    const title = titleOf(useTribunal(), userId)
    if (!title) return null
    const { label, hint, icon: Icon, tone } = TITLES[title]

    return (
        <span className={cn(tone, 'shrink-0 align-middle', compact && '!p-1', className)} title={hint}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className={compact ? 'sr-only' : undefined}>{label}</span>
        </span>
    )
}

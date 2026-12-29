import React from 'react'
import { cn } from '@lib/utils'

interface EmptyStateProps {
    icon?: React.ReactNode
    title: string
    description?: string
    action?: React.ReactNode
    className?: string
    compact?: boolean
}

/**
 * Generic empty state component for empty lists and no-data scenarios.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
    icon,
    title,
    description,
    action,
    className,
    compact = false,
}) => (
    <div
        className={cn(
            'relative flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-white/[0.045] px-6 text-center',
            compact ? 'py-8' : 'py-12',
            className
        )}
    >
        {icon ? <div className="mb-4 text-gray-400">{icon}</div> : null}
        <h3 className="relative text-base font-bold text-white">{title}</h3>
        {description ? (
            <p className="relative mt-1.5 max-w-xs text-sm leading-relaxed text-gray-400">{description}</p>
        ) : null}
        {action ? <div className="relative mt-5">{action}</div> : null}
    </div>
)

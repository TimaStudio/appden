import React from 'react'
import { AmbientMesh } from '@features/visuals/AmbientMesh'
import { cn } from '@lib/utils'

/**
 * The Appden mark: a door ajar whose leaf, seen in perspective, is also a play button.
 * Opening = text colour, leaf = accent, so it follows the active theme.
 */
export const BrandMark: React.FC<{ className?: string; animated?: boolean }> = ({ className, animated = false }) => (
    <svg viewBox="0 0 512 512" fill="none" aria-hidden="true" className={cn('h-9 w-9 text-white', className)}>
        <path d="M96 64H416V448H96Z" fill="currentColor" />
        <path d="M96 64L328 152V360L96 448Z" className={cn('brand-light text-brand-500', animated && 'brand-light-pulse')} fill="currentColor" />
        <circle cx="288" cy="258" r="15" fill="currentColor" />
    </svg>
)

/** Mark + wordmark, used by the sidebar and the auth screens. */
export const BrandLockup: React.FC<{ className?: string; markClassName?: string }> = ({ className, markClassName }) => (
    <span className={cn('inline-flex items-center gap-2', className)}>
        <BrandMark className={cn('h-7 w-7', markClassName)} />
        <span className="brand-wordmark font-headline text-[1.15rem] font-extrabold tracking-[-0.01em] text-white">The Appden</span>
    </span>
)

interface AmbientBackgroundProps {
    className?: string
    /** Colours of what is playing. With them, a slow mesh gradient replaces the brand aurora. */
    palette?: string[] | null
    /** The mesh drifts while playing and comes to rest when paused. */
    playing?: boolean
    /** Something covers the backdrop: stop drawing it. */
    suspended?: boolean
}

/** Backdrop of the app shell: CSS aurora, or a mesh in the cover's colours. Respects reduced motion. */
export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({ className, palette, playing = false, suspended = false }) => (
    <div aria-hidden="true" className={cn('ambient-bg grain', className)} data-mesh={palette ? 'on' : undefined}>
        {palette ? <AmbientMesh colors={palette} playing={playing} suspended={suspended} /> : null}
    </div>
)

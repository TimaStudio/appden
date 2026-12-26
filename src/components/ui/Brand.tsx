import React from 'react'
import { AmbientMesh } from '@features/visuals/AmbientMesh'
import { cn } from '@lib/utils'

/**
 * The Appden mark: the doorway of a den with the play light glowing inside.
 * Frame = secondary colour, light = accent, so it follows the active theme.
 */
export const BrandMark: React.FC<{ className?: string; animated?: boolean }> = ({ className, animated = false }) => (
    <svg viewBox="0 0 512 512" fill="none" aria-hidden="true" className={cn('h-9 w-9 text-accent-soft', className)}>
        <path
            d="M104 244A152 152 0 0 1 408 244V404Q408 424 388 424H332Q316 424 316 408V262A60 60 0 0 0 196 262V408Q196 424 180 424H124Q104 424 104 404Z"
            fill="currentColor"
        />
        <path
            d="M230 304L230 384L292 344Z"
            className={cn('brand-light text-brand-400', animated && 'brand-light-pulse')}
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="22"
            strokeLinejoin="round"
        />
    </svg>
)

/** Mark + wordmark, used by the sidebar and the auth screens. */
export const BrandLockup: React.FC<{ className?: string; markClassName?: string }> = ({ className, markClassName }) => (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
        <BrandMark className={cn('h-8 w-8', markClassName)} />
        <span className="brand-wordmark font-headline text-[1.15rem] font-extrabold tracking-[-0.01em] text-white">
            The Appden
        </span>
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

import React, { useEffect, useState } from 'react'
import { Sleeve } from '@components/music/sleeve'
import { coverAt, coverSrcSet } from '@lib/images'
import { cn } from '@lib/utils'

interface CoverProps {
    src?: string | null
    alt: string
    className?: string
    iconClassName?: string
    /** Seed of the drawn sleeve when there is no artwork. */
    seed?: string
    children?: React.ReactNode
    /** Rendered width, so the browser downloads a copy of about that size. */
    sizes?: string
}

/** Square-ish artwork with a graceful fallback when the image is missing or fails. */
export const Cover: React.FC<CoverProps> = ({ src, alt, className, seed, children, sizes = '48px' }) => {
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        setFailed(false)
    }, [src])

    return (
        <div data-cover className={cn('relative shrink-0 overflow-hidden bg-surface-600', className)}>
            {src && !failed ? (
                <img
                    // `sizes` and `srcSet` go before `src`, or Safari downloads `src` first.
                    sizes={coverSrcSet(src) ? sizes : undefined}
                    srcSet={coverSrcSet(src)}
                    src={coverAt(src, 480)}
                    alt={alt}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full object-cover"
                    onError={() => setFailed(true)}
                />
            ) : (
                <Sleeve seed={seed ?? alt} className="h-full w-full" />
            )}
            {children}
        </div>
    )
}

/** Animated "now playing" bars. */
export const EqualizerBars: React.FC<{ playing: boolean; className?: string }> = ({ playing, className }) => (
    <span className={cn('inline-flex h-3.5 items-end gap-[3px]', className)} aria-hidden="true">
        {['animate-eq-1', 'animate-eq-2', 'animate-eq-3'].map((anim) => (
            <span
                key={anim}
                className={cn('h-full w-[3px] origin-bottom rounded-full bg-current', playing ? anim : 'scale-y-[0.35]')}
            />
        ))}
    </span>
)

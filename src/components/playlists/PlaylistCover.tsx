import React from 'react'
import { Cover } from '@components/music/Cover'
import { cn } from '@lib/utils'

interface PlaylistCoverProps {
    /** Covers of the first songs, in order. */
    covers: Array<{ id: string; cover_url: string | null }>
    seed: string
    className?: string
    iconClassName?: string
}

/** 2×2 mosaic of the first four covers, one cover when there are fewer, a drawn sleeve when empty. */
export const PlaylistCover: React.FC<PlaylistCoverProps> = ({ covers, seed, className }) => {
    const withArt = covers.filter((cover) => !!cover.cover_url)

    if (withArt.length >= 4) {
        return (
            <div className={cn('grid shrink-0 grid-cols-2 grid-rows-2 overflow-hidden bg-surface-600', className)}>
                {withArt.slice(0, 4).map((cover) => (
                    <Cover key={cover.id} src={cover.cover_url} alt="" seed={cover.id} className="h-full w-full" />
                ))}
            </div>
        )
    }

    if (withArt.length > 0) {
        return <Cover src={withArt[0].cover_url} alt="" seed={withArt[0].id} className={className} />
    }

    return <Cover src={null} alt="" seed={covers[0]?.id ?? seed} className={className} />
}

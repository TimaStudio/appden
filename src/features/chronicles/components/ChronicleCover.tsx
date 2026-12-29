import React, { useMemo } from 'react'
import { sleeveColors } from '@components/music/sleeve'
import type { Chronicle } from '@features/chronicles/types'
import { fieldStyle } from '@features/visuals/coverField'
import { coverAt, coverSrcSet } from '@lib/images'
import { hexToRgb } from '@lib/theme/color'
import { cn } from '@lib/utils'

/** Cover of a story: its photo with the title on it, or a flat colour while there are no photos. */
export const ChronicleCover: React.FC<{ chronicle: Chronicle; className?: string; titleClassName?: string; as?: 'h1' | 'h3' }> = ({ chronicle, className, titleClassName, as: Tag = 'h3' }) => {
    const field = useMemo(() => fieldStyle(hexToRgb(sleeveColors(chronicle.id)[0])), [chronicle.id])
    const photo = chronicle.cover_url
    return (
        <div data-field={photo ? undefined : ''} style={photo ? undefined : field} className={cn('relative overflow-hidden rounded-xl bg-background', className)}>
            {photo ? (
                <>
                    <img src={coverAt(photo, 1024)} srcSet={coverSrcSet(photo)} sizes="(min-width: 768px) 720px, 94vw" alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-[#0e0e0e]/80 to-transparent" />
                </>
            ) : null}
            <Tag className={cn('absolute inset-x-0 bottom-0 text-balance break-words p-4 font-headline font-extrabold', photo ? 'text-[#f6f6f2]' : 'text-white', titleClassName, '!leading-[0.98]')}>{chronicle.title}</Tag>
        </div>
    )
}

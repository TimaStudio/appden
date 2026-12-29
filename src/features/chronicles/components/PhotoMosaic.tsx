import React from 'react'
import { coverAt, coverSrcSet } from '@lib/images'
import type { ChronicleEntry } from '@features/chronicles/types'

/** Photos in rows that keep every proportion: each one gets the width its shape needs. */
export const PhotoMosaic: React.FC<{ entry: ChronicleEntry; onOpen: (index: number) => void }> = ({ entry, onOpen }) => {
    const photos = entry.photos.map((photo, index) => ({ ...photo, index, url: entry.photo_urls?.[index] ?? null, ratio: Math.max(0.5, Math.min(2.4, photo.w / Math.max(photo.h, 1))) }))
    const rows: Array<typeof photos> = []
    for (const photo of photos) {
        const row = rows[rows.length - 1]
        const width = row?.reduce((sum, item) => sum + item.ratio, 0) ?? 0
        if (row && width + photo.ratio <= 2.7 && row.length < 3) row.push(photo)
        else rows.push([photo])
    }
    return (
        <div className="space-y-1 overflow-hidden rounded-lg">
            {rows.map((row) => (
                <div key={row[0].path} className="flex gap-1">
                    {row.map((photo) => (
                        <button
                            key={photo.path}
                            type="button"
                            onClick={() => onOpen(photo.index)}
                            style={{ flexGrow: photo.ratio, flexBasis: 0, aspectRatio: row.length === 1 ? Math.max(photo.ratio, 0.8) : photo.ratio }}
                            className="block min-w-0 bg-white/[0.08]"
                            aria-label={`Ver foto ${photo.index + 1} de ${photos.length}`}
                        >
                            {photo.url ? (
                                <img src={coverAt(photo.url, 1024)} srcSet={coverSrcSet(photo.url)} sizes={row.length === 1 ? '(min-width: 768px) 640px, 94vw' : '48vw'} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            ) : null}
                        </button>
                    ))}
                </div>
            ))}
        </div>
    )
}

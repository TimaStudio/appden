import React, { useEffect, useState } from 'react'
import { DEFAULT_PAGE_SIZE } from '@lib/constants'

/**
 * Shows a long list little by little, in the same scroll. Playback still uses the whole list.
 * Changing `resetKey` (another search, another group) goes back to the first block.
 */
export function usePagedList<T>(items: T[], resetKey = '') {
    const [shown, setShown] = useState(DEFAULT_PAGE_SIZE)

    useEffect(() => {
        setShown(DEFAULT_PAGE_SIZE)
    }, [resetKey])

    return { visible: items.slice(0, shown), left: Math.max(0, items.length - shown), more: () => setShown((value) => value + DEFAULT_PAGE_SIZE) }
}

/** Button at the end of a list with songs still to show. */
export const ShowMore: React.FC<{ list: Pick<ReturnType<typeof usePagedList>, 'left' | 'more'> }> = ({ list }) =>
    list.left > 0 ? (
        <button type="button" onClick={list.more} className="btn-secondary mt-3 w-full">
            Ver más ({list.left})
        </button>
    ) : null

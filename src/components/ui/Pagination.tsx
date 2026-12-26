import { storageNamespace } from '@lib/demo/flag'
import React, { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { Chip } from '@components/ui/Chip'
import { DEFAULT_PAGE_SIZE } from '@lib/constants'

/** 0 means "all". */
const PAGE_SIZES = [DEFAULT_PAGE_SIZE, 50, 0] as const

/** How many songs each list shows, remembered on the device and shared by all lists. */
const usePageSize = create<{ pageSize: number; setPageSize: (pageSize: number) => void }>()(
    persist((set) => ({ pageSize: DEFAULT_PAGE_SIZE, setPageSize: (pageSize) => set({ pageSize }) }), {
        name: `${storageNamespace}:list-page-size`,
    })
)

/**
 * Slices a list into pages. `offset` is the position of the first visible item, so
 * playback can still use the whole list. Changing `resetKey` goes back to page 1.
 */
export function usePagedList<T>(items: T[], resetKey = '') {
    const pageSize = usePageSize((state) => state.pageSize)
    const [page, setPage] = useState(0)

    useEffect(() => {
        setPage(0)
    }, [resetKey, pageSize])

    const size = pageSize || Math.max(items.length, 1)
    const pages = Math.max(1, Math.ceil(items.length / size))
    const current = Math.min(page, pages - 1)
    const offset = current * size

    return {
        visible: items.slice(offset, offset + size),
        offset,
        page: current,
        pages,
        total: items.length,
        setPage,
    }
}

type Paged = ReturnType<typeof usePagedList>

/** "Mostrar 20 · 50 · Todas" and the range being shown. Hidden for short lists. */
export const PageSizePicker: React.FC<{ list: Paged }> = ({ list }) => {
    const { pageSize, setPageSize } = usePageSize()
    if (list.total <= DEFAULT_PAGE_SIZE) return null

    return (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Canciones por página">
            <span className="text-xs text-gray-500">Mostrar</span>
            {PAGE_SIZES.map((size) => (
                <Chip
                    key={size}
                    variant={pageSize === size ? 'active' : 'default'}
                    onClick={() => setPageSize(size)}
                    aria-pressed={pageSize === size}
                    className="!min-h-[2.5rem] !min-w-[2.75rem] justify-center"
                >
                    {size || 'Todas'}
                </Chip>
            ))}
            <span className="ml-auto text-xs tabular text-gray-500" aria-live="polite">
                {list.offset + 1}–{list.offset + list.visible.length} de {list.total}
            </span>
        </div>
    )
}

/** Previous / next buttons; scrolls back to the top of the list on page change. */
export const Pager: React.FC<{ list: Paged }> = ({ list }) => {
    const ref = useRef<HTMLDivElement>(null)
    if (list.pages <= 1) return null

    const go = (page: number) => {
        list.setPage(page)
        // Instant, so it also respects people who turned animations off.
        ref.current?.closest('[data-scroll-root]')?.scrollTo({ top: 0 })
    }

    return (
        <nav ref={ref} className="flex items-center justify-between gap-3 pt-2" aria-label="Páginas">
            <button type="button" onClick={() => go(list.page - 1)} disabled={list.page === 0} className="btn-secondary !px-4 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />
                Anterior
            </button>
            <span className="text-sm tabular text-gray-400">
                {list.page + 1} / {list.pages}
            </span>
            <button type="button" onClick={() => go(list.page + 1)} disabled={list.page >= list.pages - 1} className="btn-secondary !px-4 disabled:opacity-40">
                Siguiente
                <ChevronRight className="h-4 w-4" />
            </button>
        </nav>
    )
}

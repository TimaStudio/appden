import React, { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Share2 } from 'lucide-react'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Modal } from '@components/ui/Modal'
import { useToast } from '@components/ui/Toast'
import { centsToAmount } from '@features/debts/split'
import { useGroupDay, useGroupHistory } from '@features/group-life/hooks'
import { buildMonthlyTicket, type TribunalSeat } from '@features/group-life/insights'
import { playerPersistence } from '@features/player/player.persistence'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { proceduralPalette, useCoverPalette } from '@features/visuals/coverPalette'
import { renderTicket, TICKET_HEIGHT, TICKET_WIDTH, type TicketData } from '@features/visuals/ticket/drawTicket'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { formatMoney, sanitizeFilename } from '@lib/utils'
import { debtsService } from '@services/debts.service'
import { groupsService } from '@services/groups.service'
import { songsService } from '@services/songs.service'
import type { Song } from '@/types'

interface TicketSheetProps {
    open: boolean
    onClose: () => void
}

type Rendered = { file: File; url: string }

function monthName(month: string): string {
    const [year, index] = month.split('-').map(Number)
    const name = new Date(year, index - 1, 1).toLocaleDateString('es-ES', { month: 'long' })
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`
}

/** Song played the most this month on this device, among the group's songs. */
function mostPlayedHere(month: string, songs: Song[], userId: string | null): { song: Song; plays: number } | null {
    const byId = new Map(songs.map((song) => [song.id, song]))
    const plays = new Map<string, number>()
    for (const item of playerPersistence.loadHistory()) {
        if (item.playedAt.startsWith(month) && item.userId === userId && byId.has(item.songId)) plays.set(item.songId, (plays.get(item.songId) ?? 0) + 1)
    }
    const [top] = Array.from(plays.entries()).sort((a, b) => b[1] - a[1])
    const song = top ? byId.get(top[0]) : undefined
    return song ? { song, plays: top[1] } : null
}

function ticketCode(month: string, groupId: string): string {
    let hash = 7
    for (const char of `${groupId}${month}`) hash = (hash * 31 + char.charCodeAt(0)) % 1_000_000
    return `${month.replace('-', '')}${String(hash).padStart(6, '0')}`
}

/** Monthly summary of the group as an image to share. Everything is computed and drawn on the device. */
export const TicketSheet: React.FC<TicketSheetProps> = ({ open, onClose }) => (
    <Modal open={open} onClose={onClose} title="Ticket del mes" description="Una imagen para el chat del grupo. Se crea en tu móvil." size="sm">
        <TicketContent />
    </Modal>
)

const TicketContent: React.FC = () => {
    const { userId } = useAuth()
    const { groupId, activeGroup } = useActiveGroup()
    const { error: toastError, success } = useToast()
    const currentSong = useAdvancedPlayerStore((state) => state.currentSong)
    const palette = useCoverPalette(currentSong?.cover_url, currentSong?.id ?? groupId)
    const [issued] = useState(() => new Date())
    const [rendered, setRendered] = useState<Rendered | null>(null)
    const [renderError, setRenderError] = useState<unknown>(null)
    const [attempt, setAttempt] = useState(0)

    const debts = useQuery({
        queryKey: ['debts', groupId],
        queryFn: () => debtsService.getDebts(groupId!),
        enabled: !!groupId,
    })
    const members = useQuery({
        queryKey: ['members', groupId],
        queryFn: () => groupsService.getGroupMembers(groupId!),
        enabled: !!groupId,
    })
    const live = useGroupDay()
    const history = useGroupHistory()
    const month = live.today.slice(0, 7)

    const ticket = useMemo(
        () => (debts.data && live.day && history.data ? buildMonthlyTicket(month, debts.data, [live.day, ...history.data]) : null),
        [debts.data, live.day, history.data, month]
    )

    // Only needed when nobody has voted this month; usually already loaded by the home page.
    const needsPlays = !!ticket && !ticket.anthem
    const songs = useQuery({
        queryKey: ['songs', groupId, userId],
        queryFn: () => songsService.getSongs(groupId!, userId!),
        enabled: needsPlays && !!groupId && !!userId,
    })
    const waiting = !ticket || members.isLoading || (needsPlays && songs.isLoading)

    const data = useMemo<TicketData | null>(() => {
        if (!ticket || waiting || !groupId) return null
        const nameOf = (id: string) => members.data?.find((member) => member.user_id === id)?.profile?.display_name
        const money = (cents: number) => formatMoney(centsToAmount(cents), ticket.tribunal.currency)
        const seat = (value: TribunalSeat | null) =>
            value ? { name: value.profile?.display_name || nameOf(value.userId) || 'Alguien del grupo', amount: money(value.cents) } : null

        const played = ticket.anthem ? null : mostPlayedHere(month, songs.data ?? [], userId)
        const droppedBy = ticket.anthem ? nameOf(ticket.anthem.droppedBy) : null
        const anthem = ticket.anthem
            ? {
                  title: ticket.anthem.title,
                  artist: ticket.anthem.artist,
                  detail: `${ticket.anthem.points} ${ticket.anthem.points === 1 ? 'punto' : 'puntos'}${droppedBy ? `, tema de ${droppedBy}` : ''}`,
              }
            : played
              ? {
                    title: played.song.title,
                    artist: played.song.artist_name,
                    detail: `Sin votos: lo más oído en este móvil (${played.plays})`,
                }
              : null

        return {
            groupName: activeGroup?.name ?? 'The Appden',
            monthLabel: monthName(month),
            issuedAt: issued.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ''),
            code: ticketCode(month, groupId),
            circulating: money(ticket.tribunal.circulatingCents),
            defaulter: seat(ticket.tribunal.defaulter),
            patron: seat(ticket.patron),
            anthem,
            counts: [
                { label: 'Temas del día', value: ticket.dropCount },
                { label: 'Deudas saldadas', value: ticket.settledCount },
                { label: 'Giros de ruleta', value: ticket.spinCount },
            ],
            colors: palette ?? proceduralPalette(groupId),
        }
    }, [ticket, waiting, groupId, members.data, songs.data, userId, activeGroup?.name, month, issued, palette])

    useEffect(() => {
        if (!data) return
        let cancelled = false
        let url: string | null = null
        setRenderError(null)
        renderTicket(data).then(
            (blob) => {
                if (cancelled) return
                url = URL.createObjectURL(blob)
                const name = `ticket-${sanitizeFilename(data.groupName.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))}-${month}.png`
                setRendered({ url, file: new File([blob], name, { type: 'image/png' }) })
            },
            (error: unknown) => {
                if (!cancelled) setRenderError(error)
            }
        )
        return () => {
            cancelled = true
            if (url) URL.revokeObjectURL(url)
            setRendered(null)
        }
    }, [data, month, attempt])

    const loadError = debts.error ?? live.error ?? history.error
    if (loadError || renderError) {
        const retry = () => {
            if (debts.error) void debts.refetch()
            if (live.error) void live.refetch()
            if (history.error) void history.refetch()
            if (renderError) setAttempt((value) => value + 1)
        }
        return <ErrorNotice title="No se pudo preparar el ticket" error={loadError ?? renderError} onRetry={retry} />
    }

    const canShare = !!rendered && typeof navigator.canShare === 'function' && navigator.canShare({ files: [rendered.file] })

    // The image is ready before the tap: Safari cancels the share if it has to wait for it.
    const share = async () => {
        if (!rendered) return
        try {
            await navigator.share({ files: [rendered.file] })
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return
            toastError('No se pudo compartir', 'Descarga la imagen y envíala desde tus fotos.')
        }
    }

    const download = () => {
        if (!rendered) return
        const link = document.createElement('a')
        link.href = rendered.url
        link.download = rendered.file.name
        document.body.appendChild(link)
        link.click()
        link.remove()
        success('Ticket descargado')
    }

    return (
        <div className="space-y-4">
            <div
                className="mx-auto overflow-hidden rounded-2xl"
                style={{ aspectRatio: `${TICKET_WIDTH} / ${TICKET_HEIGHT}`, height: 'min(58dvh, 34rem)', maxWidth: '100%' }}
            >
                {rendered ? (
                    <img src={rendered.url} alt={`Ticket de ${data?.groupName ?? 'tu grupo'}, ${monthName(month)}`} className="h-full w-full animate-fade-in object-contain" />
                ) : (
                    <div className="skeleton-shimmer grid h-full w-full place-items-center" role="status">
                        <span className="text-sm text-gray-400">Imprimiendo…</span>
                    </div>
                )}
            </div>

            <div className={canShare ? 'grid grid-cols-2 gap-2' : 'grid'}>
                <button type="button" onClick={download} disabled={!rendered} className={canShare ? 'btn-secondary' : 'btn-primary'}>
                    <Download className="h-4 w-4" />
                    Descargar PNG
                </button>
                {canShare ? (
                    <button type="button" onClick={() => void share()} className="btn-primary">
                        <Share2 className="h-4 w-4" />
                        Compartir
                    </button>
                ) : null}
            </div>
        </div>
    )
}

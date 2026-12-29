import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion'
import { ChevronDown, FileText, ListMusic, PartyPopper } from 'lucide-react'
import { Cover } from '@components/music/Cover'
import { FavoriteHeart } from '@components/ui/FavoriteHeart'
import { Modal } from '@components/ui/Modal'
import { StretchTitle } from '@components/ui/StretchTitle'
import { SleepTimerButton } from '@features/player/components/SleepTimer'
import { nextRepeatMode, PlayerControls } from '@features/player/components/PlayerControls'
import { ProgressBar } from '@features/player/components/ProgressBar'
import { QueuePanel } from '@features/player/components/QueuePanel'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useCoverField } from '@features/visuals/coverField'
import { usePartyStore } from '@features/visuals/party.store'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useFavoriteToggle } from '@hooks/useFavoriteToggle'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { ROUTES } from '@lib/constants'
import { getSongAlbumRouteId, getSongMemberCredits } from '@features/music/utils/library'

export const FullPlayer: React.FC = () => {
    const navigate = useNavigate()
    const { activeGroup } = useActiveGroup()
    const currentSong = useAdvancedPlayerStore((state) => state.currentSong)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const repeatMode = useAdvancedPlayerStore((state) => state.repeatMode)
    const isShuffle = useAdvancedPlayerStore((state) => state.isShuffle)
    const volume = useAdvancedPlayerStore((state) => state.volume)
    const metrics = useAdvancedPlayerStore((state) => state.metrics)
    const isOpen = useAdvancedPlayerStore((state) => state.isFullPlayer)
    const queue = useAdvancedPlayerStore((state) => state.queue)
    const queueIndex = useAdvancedPlayerStore((state) => state.queueIndex)
    const isQueueOpen = useAdvancedPlayerStore((state) => state.isQueueOpen)
    const toggleFullPlayer = useAdvancedPlayerStore((state) => state.toggleFullPlayer)
    const togglePlayPause = useAdvancedPlayerStore((state) => state.togglePlayPause)
    const next = useAdvancedPlayerStore((state) => state.next)
    const previous = useAdvancedPlayerStore((state) => state.previous)
    const seekTo = useAdvancedPlayerStore((state) => state.seekTo)
    const setVolume = useAdvancedPlayerStore((state) => state.setVolume)
    const setRepeatMode = useAdvancedPlayerStore((state) => state.setRepeatMode)
    const toggleShuffle = useAdvancedPlayerStore((state) => state.toggleShuffle)
    const removeFromQueue = useAdvancedPlayerStore((state) => state.removeFromQueue)
    const reorderQueue = useAdvancedPlayerStore((state) => state.reorderQueue)
    const playSong = useAdvancedPlayerStore((state) => state.playSong)
    const toggleQueuePanel = useAdvancedPlayerStore((state) => state.toggleQueuePanel)

    const dragControls = useDragControls()
    const field = useCoverField(currentSong?.cover_url, currentSong?.id)
    const partyOpen = usePartyStore((state) => state.open)
    const showParty = usePartyStore((state) => state.show)
    const isWide = useMediaQuery('(min-width: 768px)')
    const isShort = useMediaQuery('(max-height: 700px)')
    const titleMax = isWide ? 112 : isShort ? 40 : 68
    const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)')
    const favorite = useFavoriteToggle(currentSong?.id, currentSong?.is_favorite)
    const [swipeDirection, setSwipeDirection] = useState(0)

    const close = () => toggleFullPlayer(false)
    const primaryArtist = currentSong ? getSongMemberCredits(currentSong)[0] : undefined
    const albumRouteId = currentSong ? getSongAlbumRouteId(currentSong) : null
    const goTo = (path: string) => {
        close()
        navigate(path)
    }

    useEffect(() => {
        if (!isOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !useAdvancedPlayerStore.getState().isQueueOpen) close()
            if (event.key === ' ' && event.target === document.body) {
                event.preventDefault()
                void togglePlayPause()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isOpen])

    const handleSheetDragEnd = (_event: unknown, info: PanInfo) => {
        if (info.offset.y > 140 || info.velocity.y > 700) close()
    }

    const handleCoverDragEnd = (_event: unknown, info: PanInfo) => {
        if (info.offset.x < -80) {
            setSwipeDirection(1)
            void next()
        } else if (info.offset.x > 80) {
            setSwipeDirection(-1)
            void previous()
        }
    }

    const openDetails = () => {
        if (!currentSong) return
        close()
        navigate(ROUTES.SONG(currentSong.id))
    }

    return (
        <AnimatePresence>
            {currentSong && isOpen ? (
                <motion.div
                    key="full-player"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Reproductor"
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 380, damping: 40 }}
                    drag="y"
                    dragControls={dragControls}
                    dragListener={false}
                    dragConstraints={{ top: 0, bottom: 0 }}
                    dragElastic={{ top: 0, bottom: 0.7 }}
                    onDragEnd={handleSheetDragEnd}
                    data-field
                    style={field}
                    className="fixed inset-0 z-[90] overflow-hidden bg-background text-white"
                >
                    <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-[env(safe-area-inset-top)] md:px-10">
                        <div onPointerDown={(event) => dragControls.start(event)} className="flex h-14 shrink-0 touch-none items-center gap-1">
                            <button onClick={close} className="icon-btn -ml-3 text-white" aria-label="Minimizar reproductor">
                                <ChevronDown className="h-7 w-7" />
                            </button>
                            <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{activeGroup?.name ?? 'The Appden'}</p>
                            <button onClick={showParty} className="icon-btn text-white" aria-label="Modo fiesta" title="Modo fiesta">
                                <PartyPopper className="h-[22px] w-[22px]" />
                            </button>
                            <button onClick={() => toggleQueuePanel(true)} className="icon-btn -mr-3 text-white" aria-label="Ver cola">
                                <ListMusic className="h-6 w-6" />
                            </button>
                        </div>

                        <div className="flex min-h-0 flex-1 flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-end md:gap-12 md:pb-10">
                            <div className="flex min-h-0 flex-1 items-center justify-center md:h-full md:items-end">
                                <AnimatePresence mode="popLayout" initial={false} custom={swipeDirection}>
                                    <motion.div
                                        key={currentSong.id}
                                        custom={swipeDirection}
                                        initial={{ opacity: 0, x: swipeDirection * 60 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: swipeDirection * -60 }}
                                        transition={{ type: 'spring', stiffness: 340, damping: 34 }}
                                        drag="x"
                                        dragSnapToOrigin
                                        dragElastic={0.4}
                                        dragConstraints={{ left: 0, right: 0 }}
                                        onDragEnd={handleCoverDragEnd}
                                        className="aspect-square h-full max-h-[min(100%,calc(100vw-2.5rem))] max-w-full touch-pan-y md:h-auto md:max-h-none md:w-full"
                                    >
                                        <Cover
                                            src={currentSong.cover_url}
                                            alt={`Portada de ${currentSong.title}`}
                                            seed={currentSong.id}
                                            sizes="(min-width: 768px) 520px, 92vw"
                                            className="player-cover h-full w-full rounded-lg"
                                        />
                                    </motion.div>
                                </AnimatePresence>
                            </div>

                            <div className="shrink-0">
                                <div onPointerDown={(event) => dragControls.start(event)} className="touch-none">
                                    <StretchTitle text={currentSong.title} live={isPlaying && !partyOpen} max={titleMax} className="text-white" />
                                    <div className="mt-1 flex items-center gap-3">
                                        <p className="min-w-0 flex-1 truncate text-[17px] font-medium text-gray-400">
                                            {primaryArtist?.profileId ? (
                                                <button
                                                    type="button"
                                                    onPointerDown={(event) => event.stopPropagation()}
                                                    onClick={() => goTo(ROUTES.ARTIST(primaryArtist.profileId!))}
                                                    className="text-white underline-offset-4 hover:underline"
                                                >
                                                    {currentSong.artist_name}
                                                </button>
                                            ) : (
                                                <span className="text-white">{currentSong.artist_name}</span>
                                            )}
                                            {currentSong.album_name ? (
                                                albumRouteId ? (
                                                    <button
                                                        type="button"
                                                        onPointerDown={(event) => event.stopPropagation()}
                                                        onClick={() => goTo(ROUTES.ALBUM(albumRouteId))}
                                                        className="ml-2 underline-offset-4 hover:underline"
                                                    >
                                                        {currentSong.album_name}
                                                    </button>
                                                ) : (
                                                    <span className="ml-2">{currentSong.album_name}</span>
                                                )
                                            ) : null}
                                        </p>
                                        <button
                                            onClick={favorite.toggle}
                                            onPointerDown={(event) => event.stopPropagation()}
                                            className="icon-btn -mr-2 text-white"
                                            aria-label={favorite.isFavorite ? 'Quitar de favoritas' : 'Añadir a favoritas'}
                                            aria-pressed={favorite.isFavorite}
                                        >
                                            <FavoriteHeart active={favorite.isFavorite} itemKey={currentSong.id} className="h-6 w-6" />
                                        </button>
                                    </div>
                                </div>

                                <ProgressBar
                                    className="mt-2"
                                    currentTime={metrics.currentTime}
                                    duration={metrics.duration || currentSong.duration_seconds || 0}
                                    bufferedRatio={metrics.buffered}
                                    onSeek={seekTo}
                                />

                                <div className="mt-2">
                                    <PlayerControls
                                        isPlaying={isPlaying}
                                        repeatMode={repeatMode}
                                        isShuffle={isShuffle}
                                        volume={volume}
                                        showVolume={finePointer}
                                        onPlayPause={() => void togglePlayPause()}
                                        onNext={() => void next()}
                                        onPrevious={() => void previous()}
                                        onToggleShuffle={toggleShuffle}
                                        onCycleRepeat={() => setRepeatMode(nextRepeatMode(repeatMode))}
                                        onVolumeChange={setVolume}
                                    />
                                </div>

                                <div className="mt-3 flex items-center justify-between text-white">
                                    <button onClick={openDetails} className="btn-ghost -ml-3 !text-white">
                                        <FileText className="h-4 w-4" />
                                        Letra y comentarios
                                    </button>
                                    <SleepTimerButton />
                                    <button onClick={() => toggleQueuePanel(true)} className="btn-ghost -mr-3 !text-white">
                                        {queue.length > queueIndex + 1 ? `${queue.length - queueIndex - 1} en cola` : 'Cola'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <Modal open={isQueueOpen} onClose={() => toggleQueuePanel(false)} title="Cola de reproducción" size="md">
                        <QueuePanel
                            queue={queue}
                            queueIndex={queueIndex}
                            isPlaying={isPlaying}
                            onPlayIndex={(index) => {
                                const song = queue[index]
                                if (!song) return
                                void playSong(song, queue, index, 0)
                            }}
                            onRemove={removeFromQueue}
                            onReorder={reorderQueue}
                        />
                    </Modal>
                </motion.div>
            ) : null}
        </AnimatePresence>
    )
}

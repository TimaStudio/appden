import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Pause, Play, X } from 'lucide-react'
import { lockScroll, unlockScroll } from '@components/ui/Modal'
import { sleeveColors } from '@components/music/sleeve'
import { dateRange, longDay } from '@features/chronicles/dates'
import type { Chronicle, ChronicleEntry } from '@features/chronicles/types'
import { fieldStyle } from '@features/visuals/coverField'
import { hexToRgb } from '@lib/theme/color'

interface Slide {
    key: string
    photo?: string
    title?: string
    text?: string
    foot: string
    seconds: number
}

/** Long texts are cut in screens that can be read from afar. */
function pages(text: string): string[] {
    const out: string[] = ['']
    for (const sentence of text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*\s*/g) ?? []) {
        if (out[out.length - 1] && out[out.length - 1].length + sentence.length > 220) out.push('')
        out[out.length - 1] += sentence
    }
    return out.map((page) => page.trim()).filter(Boolean)
}

function buildSlides(chronicle: Chronicle, entries: ChronicleEntry[]): Slide[] {
    const slides: Slide[] = [
        {
            key: 'title',
            photo: chronicle.cover_url ?? undefined,
            title: chronicle.title,
            foot: [chronicle.place, dateRange(chronicle.starts_on, chronicle.ends_on)].filter(Boolean).join(', '),
            seconds: 4.5,
        },
    ]
    for (const entry of entries) {
        const foot = `${entry.author?.display_name ?? 'Alguien'}, ${longDay(entry.day)}`
        const photos = (entry.photo_urls ?? []).filter((url): url is string => !!url)
        const texts = pages(entry.text)
        // A short text goes over its first photo; a long one gets its own screens.
        const over = texts.length === 1 && texts[0].length <= 140 && photos.length > 0
        if (!over) texts.forEach((text, index) => slides.push({ key: `${entry.id}-t${index}`, text, foot, seconds: Math.max(4, Math.min(14, text.length / 15)) }))
        photos.forEach((photo, index) => slides.push({ key: `${entry.id}-p${index}`, photo, text: over && index === 0 ? texts[0] : undefined, foot, seconds: over && index === 0 ? 6 : 4 }))
    }
    return slides
}

/** The whole story, full screen and by itself, with the soundtrack of the player underneath. */
export const Film: React.FC<{ chronicle: Chronicle; entries: ChronicleEntry[]; onClose: () => void }> = ({ chronicle, entries, onClose }) => {
    const slides = useMemo(() => buildSlides(chronicle, entries), [chronicle, entries])
    const reduceMotion = useReducedMotion()
    const [index, setIndex] = useState(0)
    const [paused, setPaused] = useState(false)
    const bar = useRef<HTMLSpanElement | null>(null)
    const elapsed = useRef(0)
    const pressed = useRef(0)
    const root = useRef<HTMLDivElement | null>(null)
    const slide = slides[index]
    const field = useMemo(() => fieldStyle(hexToRgb(sleeveColors(chronicle.id)[0])), [chronicle.id])

    const go = useCallback(
        (step: number) => {
            elapsed.current = 0
            setIndex((current) => {
                const next = current + step
                return next < 0 ? 0 : Math.min(next, slides.length)
            })
        },
        [slides.length]
    )

    // One past the last slide means the film is over.
    useEffect(() => {
        if (index >= slides.length) onClose()
    }, [index, slides.length, onClose])

    useEffect(() => {
        lockScroll()
        const before = document.activeElement as HTMLElement | null
        root.current?.focus()
        return () => {
            unlockScroll()
            before?.focus?.()
        }
    }, [])

    useEffect(() => {
        if (paused || !slide) return
        let frame = 0
        let last = performance.now()
        const tick = (now: number) => {
            // A phone coming back from the background must not skip slides.
            elapsed.current += Math.min(100, now - last)
            last = now
            const done = elapsed.current / (slide.seconds * 1000)
            if (bar.current) bar.current.style.transform = `scaleX(${Math.min(done, 1)})`
            if (done >= 1) go(1)
            else frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(frame)
    }, [slide, paused, go])

    // The next photo is ready before its turn.
    useEffect(() => {
        const next = slides[index + 1]?.photo
        if (next) new Image().src = next
    }, [slides, index])

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') onClose()
        else if (event.key === 'ArrowRight') go(1)
        else if (event.key === 'ArrowLeft') go(-1)
        else if (event.key === ' ' && event.target === root.current) {
            event.preventDefault()
            setPaused((value) => !value)
        } else return
        event.stopPropagation()
    }

    const release = (event: React.PointerEvent) => {
        const long = performance.now() - pressed.current > 280
        setPaused(false)
        if (long) return
        const { left, width } = event.currentTarget.getBoundingClientRect()
        go(event.clientX - left < width * 0.33 ? -1 : 1)
    }

    if (!slide) return null
    const onPhoto = !!slide.photo

    return createPortal(
        <div
            ref={root}
            role="dialog"
            aria-modal="true"
            aria-label={`Película de ${chronicle.title}`}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            data-field
            style={onPhoto ? undefined : field}
            className="fixed inset-0 z-[120] select-none overflow-hidden bg-background text-white outline-none"
        >
            <div
                className="absolute inset-0 touch-manipulation"
                onPointerDown={() => {
                    pressed.current = performance.now()
                    setPaused(true)
                }}
                onPointerUp={release}
                onPointerCancel={() => setPaused(false)}
                onContextMenu={(event) => event.preventDefault()}
            >
                <AnimatePresence initial={false}>
                    <motion.div key={slide.key} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.35 }}>
                        {slide.photo ? (
                            <>
                                <div className="absolute inset-0 bg-[#0e0e0e]" />
                                <motion.img
                                    src={slide.photo}
                                    alt=""
                                    draggable={false}
                                    className="absolute inset-0 h-full w-full object-cover md:object-contain"
                                    initial={{ scale: 1 }}
                                    animate={{ scale: reduceMotion ? 1 : 1.06 }}
                                    transition={{ duration: slide.seconds + 0.5, ease: 'linear' }}
                                />
                                <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0e0e0e]/70 to-transparent" />
                                <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#0e0e0e]/85 to-transparent" />
                            </>
                        ) : null}
                        <div className={`absolute inset-x-0 mx-auto max-w-3xl px-6 ${onPhoto ? 'bottom-[calc(env(safe-area-inset-bottom)+2rem)] text-[#f6f6f2]' : 'top-1/2 -translate-y-1/2'}`}>
                            {slide.title ? <h2 className="text-balance font-headline text-[clamp(2.5rem,12vw,5.5rem)] font-extrabold leading-[0.92]">{slide.title}</h2> : null}
                            {slide.text ? <p className={onPhoto ? 'text-pretty text-xl font-semibold leading-snug' : 'text-pretty text-[clamp(1.5rem,6.2vw,2.6rem)] font-semibold leading-[1.2]'}>{slide.text}</p> : null}
                            <p className="mt-4 text-[15px] font-medium">{slide.foot}</p>
                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>

            <div className={`absolute inset-x-0 top-0 mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] ${onPhoto ? 'text-[#f6f6f2]' : ''}`}>
                <div className="flex gap-1" aria-hidden="true">
                    {slides.map((item, position) => (
                        <span key={item.key} className="h-[3px] flex-1 overflow-hidden" style={{ backgroundColor: 'color-mix(in srgb, currentColor 32%, transparent)' }}>
                            {position <= index ? <span key={`${item.key}-${position === index}`} ref={position === index ? bar : undefined} className="block h-full origin-left bg-current" style={{ transform: position < index ? undefined : 'scaleX(0)' }} /> : null}
                        </span>
                    ))}
                </div>
                <div className="mt-1 flex items-center justify-between">
                    <button type="button" onClick={() => setPaused((value) => !value)} className="-ml-3 grid h-12 w-12 place-items-center" aria-label={paused ? 'Seguir' : 'Pausar'}>
                        {paused ? <Play className="h-6 w-6 fill-current" /> : <Pause className="h-6 w-6 fill-current" />}
                    </button>
                    <button type="button" onClick={onClose} className="-mr-3 grid h-12 w-12 place-items-center" aria-label="Cerrar">
                        <X className="h-7 w-7" />
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )
}

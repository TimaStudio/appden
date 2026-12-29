import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { acquireSpectrum, readSpectrum } from '@features/visuals/audioAnalysis'
import { cn } from '@lib/utils'

/** Range of the width axis of Archivo. The line rests in the middle and letters push each other. */
const REST = 92
const MIN = 62
const MAX = 125
const BANDS = 24

interface StretchTitleProps {
    text: string
    /** Letters widen and narrow with what is playing. */
    live?: boolean
    className?: string
    /** Limits of the type size, in px. */
    min?: number
    max?: number
    as?: 'h1' | 'h2' | 'p'
}

/** Splits in the number of lines asked, as even as the words allow. */
function breakLines(text: string, lines: number): string[] {
    const words = text.split(/\s+/).filter(Boolean)
    if (lines <= 1 || words.length < 2) return [words.join(' ')]
    const target = text.length / lines
    const out: string[] = ['']
    for (const word of words) {
        const last = out[out.length - 1]
        const joined = last ? `${last} ${word}` : word
        if (last && out.length < lines && joined.length > target + word.length / 2) out.push(word)
        else out[out.length - 1] = joined
    }
    return out
}

/**
 * Signature of the house: the title fills the sleeve from edge to edge, and while it sounds each
 * letter takes width from its neighbours following the spectrum. The sum stays the same, so the
 * line never moves or overflows.
 */
export const StretchTitle: React.FC<StretchTitleProps> = ({ text, live = false, className, min = 30, max = 76, as: Tag = 'h2' }) => {
    const box = useRef<HTMLHeadingElement | null>(null)
    const probe = useRef<HTMLSpanElement | null>(null)
    const reduceMotion = useReducedMotion()
    const [layout, setLayout] = useState<{ lines: string[]; size: number }>({ lines: [text], size: min })

    useLayoutEffect(() => {
        const element = box.current
        const ruler = probe.current
        if (!element || !ruler) return
        const fit = () => {
            const width = element.clientWidth
            if (!width) return
            let best = { lines: [text], size: 0 }
            for (let count = 1; count <= 3; count += 1) {
                const lines = breakLines(text, count)
                const widest = Math.max(
                    ...lines.map((line) => {
                        ruler.textContent = line
                        return ruler.offsetWidth
                    })
                )
                const size = Math.min(max, (width / Math.max(widest, 1)) * 100 * 0.985)
                if (size > best.size * 1.18) best = { lines, size }
                if (best.size >= max * 0.8 || lines.length < count) break
            }
            ruler.textContent = ''
            setLayout({ lines: best.lines, size: Math.max(14, Math.min(best.size, max)) })
        }
        fit()
        const observer = new ResizeObserver(fit)
        observer.observe(element)
        void document.fonts?.ready.then(fit)
        return () => observer.disconnect()
    }, [text, max])

    const letters = useMemo(() => layout.lines.map((line) => Array.from(line)), [layout.lines])

    useEffect(() => {
        const element = box.current
        if (!element || !live || reduceMotion) return
        const lines = Array.from(element.querySelectorAll<HTMLElement>('[data-line]')).map((line) => Array.from(line.children) as HTMLElement[])
        const release = acquireSpectrum()
        const bands = new Float32Array(BANDS)
        const smooth = new Float32Array(BANDS)
        let frame = 0
        let last = 0
        const draw = (time: number) => {
            frame = requestAnimationFrame(draw)
            // Changing the width axis relays the line out: 30 fps is plenty and leaves the phone cool.
            if (time - last < 32) return
            last = time
            readSpectrum(bands)
            for (let i = 0; i < BANDS; i += 1) smooth[i] += (bands[i] - smooth[i]) * 0.3
            for (const spans of lines) {
                const levels = spans.map((_, i) => smooth[Math.floor((i / Math.max(spans.length, 1)) * BANDS)])
                const mean = levels.reduce((sum, level) => sum + level, 0) / Math.max(levels.length, 1)
                spans.forEach((span, i) => {
                    const width = Math.max(MIN, Math.min(MAX, REST + (levels[i] - mean) * 70))
                    span.style.fontStretch = `${width.toFixed(1)}%`
                })
            }
        }
        frame = requestAnimationFrame(draw)
        return () => {
            cancelAnimationFrame(frame)
            release()
            for (const spans of lines) for (const span of spans) span.style.fontStretch = ''
        }
    }, [live, reduceMotion, letters])

    return (
        <Tag ref={box} aria-label={text} className={cn('stretch-title relative w-full overflow-hidden', className)} style={{ fontSize: layout.size }}>
            <span ref={probe} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 whitespace-pre" style={{ fontSize: 100 }} />
            {letters.map((line, index) => (
                <span key={`${index}-${layout.lines[index]}`} data-line aria-hidden="true" className="block whitespace-pre">
                    {line.map((letter, position) => (
                        <span key={position}>{letter}</span>
                    ))}
                </span>
            ))}
        </Tag>
    )
}

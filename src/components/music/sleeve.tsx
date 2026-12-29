// Songs without artwork get a drawn sleeve: two flat colours and one shape, always the same for the same song.
import React from 'react'

const PAIRS: [string, string][] = [
    ['#ff5a1f', '#0e0e0e'],
    ['#9bf5a0', '#0b3d24'],
    ['#1f3bff', '#d7ddff'],
    ['#f2c400', '#0e0e0e'],
    ['#ffa3c7', '#7a0f38'],
    ['#0b5d3b', '#9bf5a0'],
    ['#e4e2d8', '#ff5a1f'],
    ['#1a1a1a', '#e8e9e5'],
    ['#6b1530', '#ffa3c7'],
    ['#8ec9ff', '#0a2a5c'],
]

function hashOf(seed: string): number {
    let hash = 2166136261
    for (let i = 0; i < seed.length; i += 1) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619)
    return hash >>> 0
}

export function sleeveColors(seed: string): [string, string] {
    return PAIRS[hashOf(seed) % PAIRS.length]
}

const SHAPES: ((ink: string) => React.ReactNode)[] = [
    // Record leaving its sleeve
    (ink) => (
        <>
            <circle cx="100" cy="50" r="40" fill={ink} />
            <circle cx="100" cy="50" r="13" fill="none" stroke="currentColor" strokeWidth="3" />
        </>
    ),
    // The door of the house
    (ink) => <path d="M22 14L68 32V68L22 86Z" fill={ink} />,
    // Speaker cone
    (ink) => (
        <>
            <circle cx="50" cy="50" r="36" fill={ink} />
            <circle cx="50" cy="50" r="22" fill="currentColor" />
            <circle cx="50" cy="50" r="9" fill={ink} />
        </>
    ),
    // Fader bank
    (ink) => (
        <>
            {[18, 34, 50, 66, 82].map((x, i) => (
                <rect key={x} x={x - 5} y={[52, 28, 40, 16, 60][i]} width="10" height={[34, 58, 46, 70, 26][i]} fill={ink} />
            ))}
        </>
    ),
    // Half moon
    (ink) => <path d="M0 50A50 50 0 0 1 100 50Z" fill={ink} />,
    // Quarter turns
    (ink) => <path d="M0 0A50 50 0 0 1 50 50H0ZM50 50A50 50 0 0 1 100 100H50Z" fill={ink} />,
    // Diagonal cut
    (ink) => <path d="M0 100L100 0V100Z" fill={ink} />,
]

export const Sleeve: React.FC<{ seed: string; className?: string }> = ({ seed, className }) => {
    const [paper, ink] = sleeveColors(seed)
    const shape = SHAPES[(hashOf(seed) >>> 8) % SHAPES.length]
    const turn = ((hashOf(seed) >>> 16) % 4) * 90
    return (
        <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className} style={{ background: paper, color: paper }}>
            <g transform={`rotate(${turn} 50 50)`}>{shape(ink)}</g>
        </svg>
    )
}

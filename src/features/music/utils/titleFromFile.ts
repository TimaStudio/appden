/** "01 - Bajo_la_luna (master).mp3" → "Bajo la luna (master)". */
export function titleFromFile(fileName: string): string {
    const base = fileName.replace(/\.[^.]+$/, '')
    const spaced = base.replace(/[_\s]+/g, ' ').trim()
    // A track number needs a separator after it: "24 horas" is a title, not track 24.
    const clean = spaced.replace(/^\d{1,3}\s*[-.)]\s*(?=\S)/, '').trim() || spaced
    return clean.charAt(0).toUpperCase() + clean.slice(1)
}

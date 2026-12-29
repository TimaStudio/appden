const LONG = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const DAY_MONTH = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })

const parse = (day: string) => new Date(`${day}T00:00:00Z`)

/** "sábado, 12 de junio" */
export const longDay = (day: string): string => LONG.format(parse(day))

/** "12 jun 2026" or "12–15 jun 2026" */
export function dateRange(from: string, to: string | null): string {
    const year = from.slice(0, 4)
    if (!to || to === from) return `${DAY_MONTH.format(parse(from))} ${year}`
    const sameMonth = from.slice(0, 7) === to.slice(0, 7)
    const start = sameMonth ? String(parse(from).getUTCDate()) : DAY_MONTH.format(parse(from))
    return `${start}–${DAY_MONTH.format(parse(to))} ${to.slice(0, 4)}`
}

import { useEffect, useState } from 'react'

/** The whole group shares one clock, wherever each phone is. */
const ZONE = 'Europe/Madrid'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

/** YYYY-MM-DD in the group's time zone. */
export const dayKey = (date: Date = new Date()): string => dayFormat.format(date)

/** Day key `offset` days away from `day` (calendar arithmetic, no time zone involved). */
export function shiftDay(day: string, offset: number): string {
    const [year, month, date] = day.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10)
}

export function msUntilMidnight(now: Date = new Date()): number {
    const [hours, minutes, seconds] = timeFormat.format(now).split(':').map(Number)
    return (86_400 - (hours * 3600 + minutes * 60 + seconds)) * 1000
}

/** Today's key; updates itself at midnight and when the app comes back from the background. */
export function useToday(): string {
    const [today, setToday] = useState(() => dayKey())

    useEffect(() => {
        let timer = 0
        const check = () => {
            setToday(dayKey())
            window.clearTimeout(timer)
            timer = window.setTimeout(check, msUntilMidnight() + 500)
        }
        const onVisible = () => {
            if (document.visibilityState === 'visible') check()
        }
        check()
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            window.clearTimeout(timer)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [])

    return today
}

/** "5 h 12 min" until the window closes. Re-renders once a minute, on the device only. */
export function useTimeLeft(): string {
    const [ms, setMs] = useState(() => msUntilMidnight())

    useEffect(() => {
        const timer = window.setInterval(() => setMs(msUntilMidnight()), 60_000)
        return () => window.clearInterval(timer)
    }, [])

    const minutes = Math.max(1, Math.ceil(ms / 60_000))
    const hours = Math.floor(minutes / 60)
    return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}

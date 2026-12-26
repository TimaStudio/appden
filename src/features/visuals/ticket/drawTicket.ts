// ============================================================
// Monthly ticket: a bar receipt over the colours of the group's music.
// 1080x1920 (story size), drawn and encoded on the device. Nothing is uploaded.
// ============================================================
import { toCss, toneColor } from '@features/visuals/coverPalette'

export const TICKET_WIDTH = 1080
export const TICKET_HEIGHT = 1920

export interface TicketPerson {
    name: string
    amount: string
}

export interface TicketData {
    groupName: string
    /** "Diciembre de 2026" */
    monthLabel: string
    /** "24/12/2026 18:32" */
    issuedAt: string
    /** Digits printed under the barcode. */
    code: string
    circulating: string
    defaulter: TicketPerson | null
    patron: TicketPerson | null
    anthem: { title: string; artist: string | null; detail: string } | null
    counts: Array<{ label: string; value: number }>
    colors: string[]
}

const PAPER = { left: 120, right: 960, top: 96, bottom: 1824 }
const MARGIN = { left: PAPER.left + 64, right: PAPER.right - 64 }
const INNER = MARGIN.right - MARGIN.left
const CENTER = TICKET_WIDTH / 2
const INK = '#1c1a22'
const FADED = '#6b6772'
const STAMP = '#c2264b'
const MONO = "ui-monospace, 'SFMono-Regular', Menlo, Consolas, 'Courier New', monospace"
const DISPLAY = "Urbanist, system-ui, 'Segoe UI', sans-serif"

/** Same shape as BrandMark (512x512). */
const DOOR = 'M104 244A152 152 0 0 1 408 244V404Q408 424 388 424H332Q316 424 316 408V262A60 60 0 0 0 196 262V408Q196 424 180 424H124Q104 424 104 404Z'
const PLAY = 'M230 304L230 384L292 344Z'

type Segmenter = { segment: (text: string) => Iterable<{ segment: string }> }
type SegmenterConstructor = new (locale: string, options: { granularity: 'grapheme' }) => Segmenter

/** Splits by visible characters, so a family emoji or an accent is never cut in half. */
function characters(text: string): string[] {
    const { Segmenter } = Intl as unknown as { Segmenter?: SegmenterConstructor }
    return Segmenter ? Array.from(new Segmenter('es', { granularity: 'grapheme' }).segment(text), (item) => item.segment) : Array.from(text)
}

function truncate(ctx: CanvasRenderingContext2D, text: string, width: number): string {
    if (ctx.measureText(text).width <= width) return text
    const chars = characters(text)
    while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…`).width > width) chars.pop()
    return `${chars.join('').trimEnd()}…`
}

/** Up to two lines, breaking at spaces when possible. */
function twoLines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
    if (ctx.measureText(text).width <= width) return [text]
    const words = text.split(/\s+/)
    let first = ''
    while (words.length > 0) {
        const candidate = first ? `${first} ${words[0]}` : words[0]
        if (ctx.measureText(candidate).width > width) break
        first = candidate
        words.shift()
    }
    return first ? [first, truncate(ctx, words.join(' '), width)] : [truncate(ctx, text, width)]
}

function write(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    font: string,
    options: { align?: CanvasTextAlign; color?: string; width?: number } = {}
): void {
    ctx.font = font
    ctx.textAlign = options.align ?? 'left'
    ctx.fillStyle = options.color ?? INK
    ctx.fillText(options.width ? truncate(ctx, text, options.width) : text, x, y)
}

/** Largest size at which the text fits in one line. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, weight: number, from: number, to: number, width: number): number {
    let size = from
    do ctx.font = `${weight} ${size}px ${DISPLAY}`
    while (ctx.measureText(text).width > width && (size -= 4) > to)
    return size
}

function backdrop(ctx: CanvasRenderingContext2D, colors: string[]): void {
    const tones = colors.map((color) => toneColor(color, 0.05, 0.32))
    ctx.fillStyle = toCss(toneColor(colors[0], 0.02, 0.05))
    ctx.fillRect(0, 0, TICKET_WIDTH, TICKET_HEIGHT)
    const spots = [[120, 160, 1000], [1000, 480, 900], [160, 1240, 950], [980, 1780, 1000]]
    spots.forEach(([x, y, radius], index) => {
        const [r, g, b] = tones[index % tones.length].map(Math.round)
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
        gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`)
        gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, TICKET_WIDTH, TICKET_HEIGHT)
    })
}

function paper(ctx: CanvasRenderingContext2D): void {
    const teeth = 30
    const step = (PAPER.right - PAPER.left) / teeth
    const depth = 18
    ctx.beginPath()
    ctx.moveTo(PAPER.left, PAPER.top)
    for (let i = 0; i < teeth; i += 1) {
        ctx.lineTo(PAPER.left + step * (i + 0.5), PAPER.top - depth)
        ctx.lineTo(PAPER.left + step * (i + 1), PAPER.top)
    }
    for (let i = teeth; i > 0; i -= 1) {
        ctx.lineTo(PAPER.left + step * i, PAPER.bottom)
        ctx.lineTo(PAPER.left + step * (i - 0.5), PAPER.bottom + depth)
    }
    ctx.lineTo(PAPER.left, PAPER.bottom)
    ctx.closePath()

    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 70
    ctx.shadowOffsetY = 30
    ctx.fillStyle = '#f6f5f8'
    ctx.fill()
    ctx.restore()

    // Slight curl of thermal paper, darker towards the edges.
    const curl = ctx.createLinearGradient(PAPER.left, 0, PAPER.right, 0)
    curl.addColorStop(0, 'rgba(40, 32, 60, 0.11)')
    curl.addColorStop(0.09, 'rgba(40, 32, 60, 0)')
    curl.addColorStop(0.91, 'rgba(40, 32, 60, 0)')
    curl.addColorStop(1, 'rgba(40, 32, 60, 0.13)')
    ctx.fillStyle = curl
    ctx.fill()
}

function cut(ctx: CanvasRenderingContext2D, y: number): void {
    ctx.save()
    ctx.strokeStyle = '#a19daa'
    ctx.lineWidth = 3
    ctx.setLineDash([12, 10])
    ctx.beginPath()
    ctx.moveTo(MARGIN.left, y)
    ctx.lineTo(MARGIN.right, y)
    ctx.stroke()
    ctx.restore()
}

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
    ctx.save()
    ctx.translate(x - size / 2, y - size / 2)
    ctx.scale(size / 512, size / 512)
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.lineWidth = 22
    ctx.lineJoin = 'round'
    ctx.fill(new Path2D(DOOR))
    const play = new Path2D(PLAY)
    ctx.fill(play)
    ctx.stroke(play)
    ctx.restore()
}

function person(ctx: CanvasRenderingContext2D, y: number, title: string, data: TicketPerson | null, empty: string, note: string): void {
    write(ctx, title, MARGIN.left, y, `600 28px ${MONO}`, { color: FADED })
    if (!data) {
        write(ctx, empty, MARGIN.left, y + 56, `800 42px ${DISPLAY}`, { width: INNER })
        return
    }
    ctx.font = `800 46px ${DISPLAY}`
    const amountWidth = ctx.measureText(data.amount).width
    write(ctx, data.amount, MARGIN.right, y + 58, `800 46px ${DISPLAY}`, { align: 'right' })
    write(ctx, data.name, MARGIN.left, y + 58, `900 52px ${DISPLAY}`, { width: INNER - amountWidth - 32 })
    write(ctx, note, MARGIN.left, y + 98, `400 26px ${MONO}`, { color: FADED, width: INNER })
}

function barcode(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, code: string): void {
    // Decorative: widths come from the digits, but it does not follow any standard.
    const bars = `9${code}9${code.split('').reverse().join('')}9`.split('').map((digit) => 1 + (Number(digit) % 4))
    const unit = width / bars.reduce((sum, bar) => sum + bar, 0)
    let cursor = x
    ctx.fillStyle = INK
    bars.forEach((bar, index) => {
        if (index % 2 === 0) ctx.fillRect(cursor, y, bar * unit, height)
        cursor += bar * unit
    })
}

function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.24)
    ctx.globalAlpha = 0.82
    ctx.globalCompositeOperation = 'multiply'
    ctx.strokeStyle = STAMP
    ctx.lineWidth = 6
    for (const ring of [radius, radius * 0.66]) {
        ctx.beginPath()
        ctx.arc(0, 0, ring, 0, Math.PI * 2)
        ctx.stroke()
    }
    mark(ctx, 0, -2, radius * 1.02, STAMP)
    const text = 'THE APPDEN ★ CUENTAS CLARAS ★ '
    ctx.font = `700 21px ${MONO}`
    ctx.fillStyle = STAMP
    ctx.textAlign = 'center'
    Array.from(text).forEach((char, index, all) => {
        ctx.save()
        ctx.rotate((index / all.length) * Math.PI * 2)
        ctx.fillText(char, 0, -radius * 0.77)
        ctx.restore()
    })
    ctx.restore()
}

export function drawTicket(ctx: CanvasRenderingContext2D, data: TicketData): void {
    backdrop(ctx, data.colors)
    paper(ctx)
    ctx.textBaseline = 'alphabetic'

    mark(ctx, CENTER, 172, 116, INK)
    const nameSize = fitSize(ctx, data.groupName, 900, 74, 46, INNER)
    write(ctx, data.groupName, CENTER, 296, `900 ${nameSize}px ${DISPLAY}`, { align: 'center', width: INNER })
    write(ctx, data.monthLabel, CENTER, 346, `600 34px ${MONO}`, { align: 'center' })
    write(ctx, `Emitido el ${data.issuedAt}`, CENTER, 388, `400 25px ${MONO}`, { align: 'center', color: FADED })

    cut(ctx, 428)
    write(ctx, 'Deuda circulando en el grupo', CENTER, 482, `600 28px ${MONO}`, { align: 'center', color: FADED })
    const totalSize = fitSize(ctx, data.circulating, 900, 148, 72, INNER)
    write(ctx, data.circulating, CENTER, 610, `900 ${totalSize}px ${DISPLAY}`, { align: 'center', width: INNER })

    cut(ctx, 660)
    person(ctx, 718, 'Top moroso', data.defaulter, 'Nadie debe nada', 'Todavía está a tiempo.')
    person(ctx, 878, 'Top mecenas', data.patron, 'Nadie ha prestado este mes', 'Lo prestado este mes.')

    cut(ctx, 1022)
    write(ctx, 'Himno oficial', MARGIN.left, 1080, `600 28px ${MONO}`, { color: FADED })
    if (data.anthem) {
        ctx.font = `900 58px ${DISPLAY}`
        const lines = twoLines(ctx, data.anthem.title, INNER)
        lines.forEach((line, index) => write(ctx, line, MARGIN.left, 1146 + index * 60, `900 58px ${DISPLAY}`))
        const y = 1146 + (lines.length - 1) * 60
        if (data.anthem.artist) write(ctx, data.anthem.artist, MARGIN.left, y + 46, `700 34px ${DISPLAY}`, { width: INNER })
        write(ctx, data.anthem.detail, MARGIN.left, y + (data.anthem.artist ? 88 : 46), `400 26px ${MONO}`, { color: FADED, width: INNER })
    } else {
        write(ctx, 'Vacante', MARGIN.left, 1146, `900 58px ${DISPLAY}`)
        write(ctx, 'Suelta tu tema del día y vota.', MARGIN.left, 1192, `400 26px ${MONO}`, { color: FADED, width: INNER })
    }

    cut(ctx, 1336)
    data.counts.forEach(({ label, value }, index) => {
        const y = 1392 + index * 48
        const font = `600 31px ${MONO}`
        ctx.font = font
        const total = String(value)
        const space = INNER - ctx.measureText(label).width - ctx.measureText(total).width
        const dots = Math.max(0, Math.floor(space / ctx.measureText('.').width) - 2)
        write(ctx, label, MARGIN.left, y, font)
        write(ctx, '.'.repeat(dots), MARGIN.right - ctx.measureText(`${total} `).width, y, font, { align: 'right', color: '#a19daa' })
        write(ctx, total, MARGIN.right, y, font, { align: 'right' })
    })

    cut(ctx, 1528)
    barcode(ctx, MARGIN.left, 1572, INNER - 240, 128, data.code)
    write(ctx, data.code.replace(/(\d{4})(?=\d)/g, '$1 '), MARGIN.left, 1738, `400 26px ${MONO}`, { color: FADED })
    stamp(ctx, MARGIN.right - 92, 1652, 108)
    write(ctx, 'Gracias por su visita. Vuelva a pagar pronto.', CENTER, 1792, `400 24px ${MONO}`, { align: 'center', color: FADED, width: INNER })
}

async function fontsReady(): Promise<void> {
    const wanted = [600, 700, 800, 900].map((weight) => document.fonts.load(`${weight} 48px Urbanist`))
    // A font that never arrives must not block the ticket: the system one takes its place.
    await Promise.race([Promise.allSettled(wanted), new Promise((resolve) => window.setTimeout(resolve, 3000))])
}

export async function renderTicket(data: TicketData): Promise<Blob> {
    await fontsReady()
    const canvas = document.createElement('canvas')
    canvas.width = TICKET_WIDTH
    canvas.height = TICKET_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Este navegador no puede dibujar el ticket.')
    drawTicket(ctx, data)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    // Safari keeps canvas memory until it is resized.
    canvas.width = 0
    canvas.height = 0
    if (!blob) throw new Error('No se pudo crear la imagen del ticket.')
    return blob
}

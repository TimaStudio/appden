// ============================================================
// Artwork sizes. The Worker serves smaller copies of a cover when the signed
// URL carries `&w=`; uploads are compressed here before they leave the phone.
// ============================================================
import { STORAGE_URL } from '@lib/storage/r2'

export const COVER_WIDTHS = [160, 480, 1024] as const
export type CoverWidth = (typeof COVER_WIDTHS)[number]

const isStoredCover = (url: string) => url.startsWith(`${STORAGE_URL}/f/covers/`)

/** The same cover at (about) `width` pixels. Other images are returned untouched. */
export function coverAt(url: string, width: CoverWidth): string
export function coverAt(url: string | null | undefined, width: CoverWidth): string | null
export function coverAt(url: string | null | undefined, width: CoverWidth): string | null {
    if (!url) return null
    return isStoredCover(url) ? `${url}&w=${width}` : url
}

/** Lets the browser pick the size from the rendered width and the screen density. */
export function coverSrcSet(url: string): string | undefined {
    return isStoredCover(url) ? COVER_WIDTHS.map((width) => `${coverAt(url, width)} ${width}w`).join(', ') : undefined
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/**
 * Scales an image down to `maxSide` pixels and re-encodes it as WebP (JPEG where the
 * browser cannot write WebP, such as Safari). Returns the original file when that
 * would not make it smaller, or when it cannot be decoded.
 */
export async function compressImage(file: File, maxSide: number, quality = 0.82): Promise<File> {
    // Re-encoding would freeze animated GIFs.
    if (file.type === 'image/gif' || typeof createImageBitmap !== 'function') return file
    try {
        const bitmap = await createImageBitmap(file)
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const context = canvas.getContext('2d')
        if (!context) return file
        context.imageSmoothingQuality = 'high'
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        bitmap.close()

        let blob = await toBlob(canvas, 'image/webp', quality)
        if (blob?.type !== 'image/webp') {
            // JPEG has no transparency: paint a dark backdrop behind the picture.
            context.globalCompositeOperation = 'destination-over'
            context.fillStyle = '#0b0e1a'
            context.fillRect(0, 0, canvas.width, canvas.height)
            blob = await toBlob(canvas, 'image/jpeg', quality)
        }
        if (!blob || (blob.size >= file.size && scale === 1)) return file
        const extension = blob.type === 'image/webp' ? 'webp' : 'jpg'
        return new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'imagen'}.${extension}`, { type: blob.type })
    } catch {
        return file
    }
}

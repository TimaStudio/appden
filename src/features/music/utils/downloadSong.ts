import { STORAGE_BUCKETS, getStorageUrl } from '@lib/firebase/client'
import type { Song } from '@/types'

const EXTENSIONS: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/webm': 'webm' }

/** Saves the file exactly as it was uploaded, named after the song. */
export async function downloadSong(song: Pick<Song, 'title' | 'artist_name' | 'audio_url' | 'mime_type'>): Promise<void> {
    const url = await getStorageUrl(STORAGE_BUCKETS.SONGS, song.audio_url)
    const response = url ? await fetch(url) : null
    if (!response?.ok) throw new Error('El archivo no está disponible ahora mismo.')
    const blob = await response.blob()

    const fromPath = /\.(\w{2,4})(?:$|\?)/.exec(song.audio_url)?.[1]
    const extension = EXTENSIONS[song.mime_type ?? ''] ?? EXTENSIONS[blob.type] ?? fromPath ?? 'mp3'
    const name = `${song.artist_name} - ${song.title}`.replace(/[\\/:*?"<>|]+/g, ' ').trim()

    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${name}.${extension}`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

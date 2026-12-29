import type { Profile } from '@/types'

export type ChronicleKind = 'viaje' | 'cena' | 'fiesta' | 'tema' | 'otro'

/** A photo keeps its proportions, so the page never jumps while it loads. */
export interface ChroniclePhoto {
    path: string
    w: number
    h: number
}

/** `chronicles/{id}`: something the group lived, told by several people. */
export interface Chronicle {
    id: string
    group_id: string
    title: string
    kind: ChronicleKind
    place: string | null
    /** YYYY-MM-DD */
    starts_on: string
    ends_on: string | null
    cover_path: string | null
    /** Soundtrack: songs of the group, in order. */
    song_ids: string[]
    created_by: string
    author_ids: string[]
    entry_count: number
    created_at: string
    updated_at: string
    authors?: Profile[]
    cover_url?: string | null
}

/** `chronicle_entries/{id}`: a piece of the story, written by one person. */
export interface ChronicleEntry {
    id: string
    chronicle_id: string
    group_id: string
    user_id: string
    /** YYYY-MM-DD the piece talks about. */
    day: string
    text: string
    photos: ChroniclePhoto[]
    song_id: string | null
    created_at: string
    updated_at: string
    author?: Profile
    photo_urls?: (string | null)[]
}

export const KIND_LABELS: Record<ChronicleKind, string> = {
    viaje: 'Viaje',
    cena: 'Cena',
    fiesta: 'Fiesta',
    tema: 'Tema',
    otro: 'Otra cosa',
}

/** Same limits as the security rules. */
export const TITLE_MAX = 80
export const TEXT_MAX = 4000
export const PHOTOS_MAX = 8
export const SONGS_MAX = 30

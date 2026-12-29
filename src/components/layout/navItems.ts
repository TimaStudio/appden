import type React from 'react'
import { BookOpen, Disc3, FolderOpen, Heart, Home, ListMusic, MessageCircle, Mic2, Music2, UserPlus, Users, Wallet } from 'lucide-react'
import { ROUTES } from '@lib/constants'

export type NavIcon = React.ComponentType<{ className?: string; strokeWidth?: number | string }>

export type NavLinkItem = {
    key: string
    label: string
    to: string
    icon: NavIcon
    match: (pathname: string) => boolean
}

export type NavSection = {
    key: 'home' | 'music' | 'chronicles' | 'debts' | 'social'
    label: string
    to: string
    icon: NavIcon
    /** Matches the section root itself (used when no child link matches). */
    matchSelf: (pathname: string) => boolean
    children?: NavLinkItem[]
}

const starts = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

export const NAV_SECTIONS: NavSection[] = [
    {
        key: 'home',
        label: 'Inicio',
        to: ROUTES.DASHBOARD,
        icon: Home,
        matchSelf: (pathname) => pathname === ROUTES.DASHBOARD,
    },
    {
        key: 'music',
        label: 'Música',
        to: ROUTES.MUSIC,
        icon: Music2,
        matchSelf: () => false,
        children: [
            {
                key: 'songs',
                label: 'Canciones',
                to: ROUTES.MUSIC,
                icon: Music2,
                match: (pathname) =>
                    starts(pathname, ROUTES.MUSIC) && !starts(pathname, ROUTES.ALBUMS) && !starts(pathname, ROUTES.ARTISTS),
            },
            { key: 'albums', label: 'Álbumes', to: ROUTES.ALBUMS, icon: Disc3, match: (pathname) => starts(pathname, ROUTES.ALBUMS) },
            {
                key: 'artists',
                label: 'Artistas',
                to: ROUTES.ARTISTS,
                icon: Mic2,
                match: (pathname) => starts(pathname, ROUTES.ARTISTS) || pathname.startsWith(`${ROUTES.PROFILE}/`),
            },
            { key: 'playlists', label: 'Playlists', to: ROUTES.PLAYLISTS, icon: ListMusic, match: (pathname) => starts(pathname, ROUTES.PLAYLISTS) },
            { key: 'favorites', label: 'Favoritas', to: ROUTES.FAVORITES, icon: Heart, match: (pathname) => starts(pathname, ROUTES.FAVORITES) },
        ],
    },
    {
        key: 'chronicles',
        label: 'Crónicas',
        to: ROUTES.CHRONICLES,
        icon: BookOpen,
        matchSelf: (pathname) => starts(pathname, ROUTES.CHRONICLES),
    },
    {
        key: 'debts',
        label: 'Cuentas',
        to: ROUTES.DEBTS,
        icon: Wallet,
        matchSelf: (pathname) => starts(pathname, ROUTES.DEBTS),
    },
    {
        key: 'social',
        label: 'Grupo',
        to: ROUTES.SOCIAL,
        icon: Users,
        matchSelf: () => false,
        children: [
            { key: 'feed', label: 'Tablón', to: ROUTES.SOCIAL, icon: MessageCircle, match: (pathname) => starts(pathname, ROUTES.SOCIAL) },
            { key: 'friends', label: 'Amigos', to: ROUTES.CONNECTIONS, icon: UserPlus, match: (pathname) => starts(pathname, ROUTES.CONNECTIONS) },
            { key: 'groups', label: 'Grupos', to: ROUTES.GROUPS, icon: Users, match: (pathname) => starts(pathname, ROUTES.GROUPS) },
            { key: 'files', label: 'Archivos', to: ROUTES.FILES, icon: FolderOpen, match: (pathname) => starts(pathname, ROUTES.FILES) },
        ],
    },
]

export type ActiveNav = {
    section: NavSection | null
    /** Most specific child link matching the path, if any. */
    child: NavLinkItem | null
}

export function resolveActiveNav(pathname: string): ActiveNav {
    for (const section of NAV_SECTIONS) {
        const child = section.children?.find((item) => item.match(pathname)) ?? null
        if (child || section.matchSelf(pathname)) return { section, child }
    }
    return { section: null, child: null }
}

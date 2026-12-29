import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { EqualizerBars } from '@components/music/Cover'
import { BrandLockup, BrandMark } from '@components/ui/Brand'
import { GroupSwitcher } from '@components/layout/GroupSwitcher'
import { NAV_SECTIONS, resolveActiveNav } from '@components/layout/navItems'
import { useShellStore } from '@components/layout/shell.store'
import { useAdvancedPlayerStore } from '@features/player/player.store'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { ROUTES } from '@lib/constants'
import { cn } from '@lib/utils'

const spring = { type: 'spring', stiffness: 520, damping: 42 } as const

/**
 * Left navigation for tablets (icon rail) and desktop (every section open, foldable into the rail).
 * Hidden on phones, where the bottom tab bar takes over.
 */
export const Sidebar: React.FC = () => {
    const isDesktop = useMediaQuery('(min-width: 1024px)')
    const collapsed = useShellStore((state) => state.sidebarCollapsed)
    const rail = !isDesktop || collapsed

    return (
        <aside
            aria-label="Menú lateral"
            className="shell-sidebar fixed inset-y-0 left-0 z-[65] hidden w-[var(--sidebar-w)] overflow-hidden pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-[width] duration-300 ease-[var(--shell-ease)] md:block"
        >
            <div className={cn('flex h-full flex-col', rail ? 'w-[var(--rail-w)]' : 'w-[var(--sidebar-full-w)]')}>
                {rail ? <Rail canExpand={isDesktop} /> : <Full />}
            </div>
        </aside>
    )
}

const Full: React.FC = () => {
    const { pathname } = useLocation()
    const toggleSidebar = useShellStore((state) => state.toggleSidebar)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const active = resolveActiveNav(pathname)

    return (
        <>
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 pl-5 pr-2.5">
                <Link to={ROUTES.DASHBOARD} className="rounded-lg" aria-label="The Appden, inicio">
                    <BrandLockup />
                </Link>
                <button type="button" onClick={toggleSidebar} className="icon-btn h-9 w-9 text-gray-500" aria-label="Plegar menú lateral" title="Plegar menú">
                    <PanelLeftClose className="h-[18px] w-[18px]" />
                </button>
            </div>

            <div className="shrink-0 px-3 pb-4">
                <GroupSwitcher variant="card" />
            </div>

            <nav aria-label="Navegación principal" className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(var(--mini-h)+1rem)]">
                <ul className="space-y-1">
                    {NAV_SECTIONS.map((section) => {
                        const isActive = active.section?.key === section.key
                        const Icon = section.icon
                        return (
                            <li key={section.key}>
                                <Link
                                    to={section.to}
                                    aria-current={isActive && !active.child ? 'page' : undefined}
                                    className={cn('nav-row text-[15px]', isActive && 'font-bold text-white')}
                                >
                                    {isActive && !active.child ? <motion.span layoutId="sidebar-active" transition={spring} className="absolute inset-0 rounded-xl bg-white/[0.09]" /> : null}
                                    <Icon className="relative h-5 w-5 shrink-0" strokeWidth={isActive ? 2.3 : 1.8} />
                                    <span className="relative flex-1">{section.label}</span>
                                    {section.key === 'music' && isPlaying ? <EqualizerBars playing className="relative text-brand-500" /> : null}
                                </Link>
                                {section.children ? (
                                    <ul className="mb-2 mt-0.5">
                                        {section.children.map((item) => {
                                            const current = active.child?.key === item.key
                                            return (
                                                <li key={item.key}>
                                                    <Link to={item.to} aria-current={current ? 'page' : undefined} className={cn('nav-sub !pl-11 text-[14px] !text-gray-400', current && 'font-bold !text-white')}>
                                                        {current ? <motion.span layoutId="sidebar-active" transition={spring} className="absolute inset-0 rounded-lg bg-white/[0.09]" /> : null}
                                                        <span className="relative">{item.label}</span>
                                                    </Link>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                ) : null}
                            </li>
                        )
                    })}
                </ul>
            </nav>
        </>
    )
}

const Rail: React.FC<{ canExpand: boolean }> = ({ canExpand }) => {
    const { pathname } = useLocation()
    const toggleSidebar = useShellStore((state) => state.toggleSidebar)
    const isPlaying = useAdvancedPlayerStore((state) => state.isPlaying)
    const activeKey = resolveActiveNav(pathname).section?.key

    return (
        <>
            <div className="flex h-16 shrink-0 items-center justify-center">
                <Link to={ROUTES.DASHBOARD} aria-label="The Appden, inicio" className="grid h-11 w-11 place-items-center rounded-xl">
                    <BrandMark className="h-8 w-8" />
                </Link>
            </div>
            <div className="flex shrink-0 justify-center pb-3">
                <GroupSwitcher variant="icon" />
            </div>
            <nav aria-label="Navegación principal" className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
                {NAV_SECTIONS.map(({ key, to, label, icon: Icon }) => {
                    const isActive = activeKey === key
                    return (
                        <Link key={key} to={to} aria-current={isActive ? 'page' : undefined} className={cn('rail-item !gap-1.5 !text-gray-400', isActive && 'font-bold !text-white')}>
                            {isActive ? <motion.span layoutId="rail-active" transition={spring} className="absolute inset-0 rounded-xl bg-white/[0.09]" /> : null}
                            <span className="relative">
                                <Icon className="h-[21px] w-[21px]" strokeWidth={isActive ? 2.3 : 1.8} />
                                {key === 'music' && isPlaying ? (
                                    <EqualizerBars playing className="absolute -right-3 -top-1 h-2.5 gap-[2px] text-brand-500 [&>span]:w-[2px]" />
                                ) : null}
                            </span>
                            <span className="relative">{label}</span>
                        </Link>
                    )
                })}
            </nav>
            {canExpand ? (
                <div className="flex shrink-0 justify-center pb-[calc(var(--mini-h)+0.75rem)]">
                    <button type="button" onClick={toggleSidebar} className="icon-btn h-10 w-10 text-gray-500" aria-label="Desplegar menú lateral" title="Desplegar menú">
                        <PanelLeftOpen className="h-[18px] w-[18px]" />
                    </button>
                </div>
            ) : null}
        </>
    )
}

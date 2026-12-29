import React from 'react'
import { Avatar } from '@components/common/Avatar'
import { StretchTitle } from '@components/ui/StretchTitle'
import { useMediaQuery } from '@hooks/useMediaQuery'
import { cn } from '@lib/utils'

export interface ProfileStat {
    label: string
    value: React.ReactNode
}

interface ProfileHeroProps {
    name: string
    username?: string | null
    avatarUrl?: string | null
    bio?: string | null
    /** Next to the username (role, "you", join date…). */
    badges?: React.ReactNode
    stats?: ProfileStat[]
    actions?: React.ReactNode
    /** Makes the avatar a button (used on your own profile). */
    onAvatarClick?: () => void
    avatarOverlay?: React.ReactNode
    className?: string
}

/** Shared profile header: photo, the name from edge to edge, bio, figures and actions. */
export const ProfileHero: React.FC<ProfileHeroProps> = ({ name, username, avatarUrl, bio, badges, stats, actions, onAvatarClick, avatarOverlay, className }) => {
    const isWide = useMediaQuery('(min-width: 768px)')
    const avatar = (
        <span className="relative block rounded-full">
            <Avatar src={avatarUrl} name={name} size="xl" className="!h-28 !w-28 !border-0 !text-4xl sm:!h-36 sm:!w-36" />
            {avatarOverlay}
        </span>
    )

    return (
        <section className={cn('animate-fade-in', className)}>
            <div className="flex items-end justify-between gap-5">
                {onAvatarClick ? (
                    <button type="button" onClick={onAvatarClick} className="rounded-full transition-transform duration-150 active:scale-95" aria-label="Cambiar foto de perfil">
                        {avatar}
                    </button>
                ) : (
                    avatar
                )}
                {stats && stats.length > 0 ? (
                    <dl className="flex gap-5 pb-1 sm:gap-8">
                        {stats.map((stat) => (
                            <div key={stat.label} className="flex flex-col-reverse text-right">
                                <dt className="text-sm text-gray-400">{stat.label}</dt>
                                <dd className="tabular font-headline text-2xl font-extrabold leading-tight text-white">{stat.value}</dd>
                            </div>
                        ))}
                    </dl>
                ) : null}
            </div>
            <StretchTitle as="h1" text={name} max={isWide ? 104 : 72} className="mt-4 text-white" />
            <div className="mt-2 flex flex-wrap items-center gap-2">
                {username ? <p className="mr-1 text-[15px] font-semibold text-gray-400">@{username}</p> : null}
                {badges}
            </div>
            {bio ? <p className="mt-3 max-w-prose whitespace-pre-wrap break-words text-base leading-relaxed text-gray-300">{bio}</p> : null}
            {actions ? <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div> : null}
        </section>
    )
}

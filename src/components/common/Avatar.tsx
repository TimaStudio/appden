import React from 'react'
import { User } from 'lucide-react'
import { STORAGE_BUCKETS, getStorageUrl } from '@lib/firebase/client'
import { sleeveColors } from '@components/music/sleeve'
import { hexToRgb, luminance } from '@lib/theme/color'
import { cn, getInitials } from '@lib/utils'

interface AvatarProps {
    src?: string | null
    name?: string | null
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    className?: string
}

const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-24 h-24 text-2xl',
}

/**
 * Avatar component: shows image if available, else initials, else generic icon.
 * `src` may be a stable Storage path (signed on read) or a legacy full URL.
 */
export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className }) => {
    const sizeClass = sizeClasses[size]
    const [resolvedSrc, setResolvedSrc] = React.useState<string | null>(null)
    const [failed, setFailed] = React.useState(false)
    const [loaded, setLoaded] = React.useState(false)

    React.useEffect(() => {
        let cancelled = false
        setFailed(false)
        setLoaded(false)

        if (!src) {
            setResolvedSrc(null)
            return () => {
                cancelled = true
            }
        }

        void getStorageUrl(STORAGE_BUCKETS.AVATARS, src)
            .then((url) => {
                if (!cancelled) setResolvedSrc(url)
            })
            .catch((error) => {
                if (!cancelled) {
                    console.error('[Avatar] Failed to resolve avatar URL:', error)
                    setResolvedSrc(null)
                }
            })

        return () => {
            cancelled = true
        }
    }, [src])

    const showImage = !!resolvedSrc && !failed
    // The initials stay underneath until the photo arrives, instead of an empty circle.
    const image = showImage ? (
        <img
            src={resolvedSrc}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn('absolute inset-0 h-full w-full rounded-full object-cover transition-opacity duration-200', !loaded && 'opacity-0')}
            // Loaded is not painted: a big photo still has to be decoded.
            onLoad={(event) => void event.currentTarget.decode().catch(() => undefined).then(() => setLoaded(true))}
            onError={() => setFailed(true)}
        />
    ) : null
    const covered = showImage && loaded

    if (name) {
        return (
            <div
                className={cn(
                    'relative flex flex-shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold',
                    sizeClass,
                    className
                )}
                style={covered ? undefined : { background: sleeveColors(name)[0], color: luminance(hexToRgb(sleeveColors(name)[0])) > 0.18 ? '#0e0e0e' : '#f6f6f2' }}
                role="img"
                aria-label={name}
            >
                {covered ? null : getInitials(name)}
                {image}
            </div>
        )
    }

    return (
        <div
            className={cn(
                'relative flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 text-gray-500',
                !covered && 'bg-surface-700',
                sizeClass,
                className
            )}
        >
            {covered ? null : <User className="h-1/2 w-1/2" />}
            {image}
        </div>
    )
}

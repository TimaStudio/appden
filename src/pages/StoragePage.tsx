import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Database, ExternalLink, HardDrive } from 'lucide-react'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { ListSkeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { useIsAppAdmin } from '@hooks/useIsAppAdmin'
import { ROUTES } from '@lib/constants'
import { cn } from '@lib/utils'
import { DATABASE_LIMIT_BYTES, usageService } from '@services/usage.service'

/** Decimal units, like the 10 GB of the storage plan. */
function size(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB']
    let value = bytes
    let unit = 0
    while (value >= 1000 && unit < units.length - 1) {
        value /= 1000
        unit += 1
    }
    return `${value.toLocaleString('es-ES', { maximumFractionDigits: value < 10 && unit > 0 ? 2 : 0 })} ${units[unit]}`
}

const percent = (used: number, limit: number) => Math.min(100, (used / limit) * 100)

const Meter: React.FC<{ icon: React.ReactNode; title: string; used: number; limit: number; note?: string }> = ({ icon, title, used, limit, note }) => {
    const share = percent(used, limit)
    return (
        <section className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-300">
                {icon}
                {title}
            </h2>
            <p className="mt-3 font-headline text-3xl font-extrabold tabular text-white">{size(Math.max(0, limit - used))} libres</p>
            <p className="mt-1 text-sm text-gray-400">
                {size(used)} usados de {size(limit)} ({share.toLocaleString('es-ES', { maximumFractionDigits: share < 1 ? 2 : 1 })} %)
            </p>
            <div
                className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/[0.08]"
                role="progressbar"
                aria-label={title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(share)}
            >
                <div
                    className={cn('h-full rounded-full', share >= 90 ? 'bg-red-400' : share >= 70 ? 'bg-amber-400' : 'bg-brand-400')}
                    style={{ width: `${Math.max(share, used > 0 ? 1 : 0)}%` }}
                />
            </div>
            {note ? <p className="mt-3 text-[13px] leading-relaxed text-gray-500">{note}</p> : null}
        </section>
    )
}

const LABELS: Record<string, string> = {
    songs: 'Canciones',
    covers: 'Portadas',
    avatars: 'Fotos de perfil',
    files: 'Archivos del grupo',
    reports: 'Imágenes de reportes antiguos',
    other: 'Otros',
}

export default function StoragePage() {
    const { userId } = useAuth()
    const { myGroups } = useActiveGroup()
    const { isAdmin } = useIsAppAdmin()

    const files = useQuery({ queryKey: ['storage-usage'], queryFn: () => usageService.getFiles(), enabled: !!userId })
    const database = useQuery({
        queryKey: ['database-usage', userId, myGroups.map((group) => group.id).join()],
        queryFn: () => usageService.estimateDatabase(userId!, myGroups),
        enabled: !!userId && myGroups.length > 0,
    })

    const usage = files.data
    const songs = usage?.categories.songs
    const songsLeft = usage && songs && songs.objects > 0 ? Math.floor((usage.limitBytes - usage.totalBytes) / (songs.bytes / songs.objects)) : null

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader back={ROUTES.PROFILE} title="Almacenamiento" description="Cuánto ocupa la app y cuánto queda gratis." />

            {files.isLoading ? (
                <ListSkeleton count={3} />
            ) : !usage ? (
                <ErrorNotice title="No pudimos medir el almacenamiento" error={files.error} onRetry={() => void files.refetch()} />
            ) : (
                <>
                    <Meter
                        icon={<HardDrive className="h-4 w-4" />}
                        title="Música e imágenes"
                        used={usage.totalBytes}
                        limit={usage.limitBytes}
                        note={songsLeft !== null ? `Caben unas ${songsLeft.toLocaleString('es-ES')} canciones más del tamaño medio actual.` : undefined}
                    />
                    <div className="list-group">
                        {Object.entries(usage.categories)
                            .filter(([, category]) => category.objects > 0)
                            .sort(([, a], [, b]) => b.bytes - a.bytes)
                            .map(([name, category]) => (
                                <div key={name} className="list-row">
                                    <span className="min-w-0 flex-1 truncate text-[15px] text-white">{LABELS[name] ?? name}</span>
                                    <span className="text-xs tabular text-gray-500">{category.objects} archivos</span>
                                    <span className="w-20 shrink-0 text-right text-sm font-semibold tabular text-gray-200">{size(category.bytes)}</span>
                                </div>
                            ))}
                    </div>
                </>
            )}

            {database.data ? (
                <Meter
                    icon={<Database className="h-4 w-4" />}
                    title="Base de datos (estimación)"
                    used={database.data.bytes}
                    limit={DATABASE_LIMIT_BYTES}
                    note={`Unos ${database.data.documents.toLocaleString('es-ES')} registros de texto: canciones, playlists, deudas y avisos.`}
                />
            ) : database.error ? (
                <ErrorNotice title="No pudimos estimar la base de datos" error={database.error} onRetry={() => void database.refetch()} />
            ) : null}

            {isAdmin ? (
                <a
                    href="https://console.firebase.google.com/project/appdenski/firestore/usage"
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost w-full justify-center gap-2"
                >
                    Cifra exacta y lecturas diarias en Firebase
                    <ExternalLink className="h-4 w-4" />
                </a>
            ) : null}
        </div>
    )
}

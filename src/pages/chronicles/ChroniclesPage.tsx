import React, { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpen, Plus } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { EmptyState } from '@components/ui/EmptyState'
import { ErrorNotice } from '@components/ui/ErrorNotice'
import { Skeleton } from '@components/ui/LoadingSkeleton'
import { PageHeader } from '@components/ui/PageHeader'
import { ChronicleCover } from '@features/chronicles/components/ChronicleCover'
import { ChronicleForm } from '@features/chronicles/components/ChronicleForm'
import { dateRange } from '@features/chronicles/dates'
import { useChronicles } from '@features/chronicles/hooks'
import { KIND_LABELS, type Chronicle } from '@features/chronicles/types'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { ROUTES } from '@lib/constants'

const ChroniclesPage: React.FC = () => {
    const navigate = useNavigate()
    const { hasGroup } = useActiveGroup()
    const [params, setParams] = useSearchParams()
    const { data, isLoading, error, refetch } = useChronicles()
    const creating = hasGroup && params.get('nueva') === '1'
    const byYear = useMemo(() => {
        const years = new Map<string, Chronicle[]>()
        for (const item of data ?? []) years.set(item.starts_on.slice(0, 4), [...(years.get(item.starts_on.slice(0, 4)) ?? []), item])
        return Array.from(years)
    }, [data])
    const openForm = () => setParams({ nueva: '1' }, { replace: true })

    return (
        <div className="page-shell animate-fade-in">
            <PageHeader
                title="Crónicas"
                description="Los viajes, las cenas y las noches, contados entre todos."
                actions={
                    <button type="button" onClick={openForm} disabled={!hasGroup} className="btn-primary !px-4">
                        <Plus className="h-4 w-4" />
                        Nueva
                    </button>
                }
            />

            {!hasGroup ? (
                <EmptyState icon={<BookOpen className="h-6 w-6" />} title="Hace falta un grupo" description="Las crónicas se escriben y se leen dentro de un grupo." action={<Link to={ROUTES.GROUPS} className="btn-primary">Ver mis grupos</Link>} />
            ) : error ? (
                <ErrorNotice title="No pudimos cargar las crónicas" error={error} onRetry={() => void refetch()} />
            ) : isLoading ? (
                <div className="space-y-6" role="status" aria-label="Cargando">
                    <Skeleton className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/10]" />
                    <Skeleton className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/10]" />
                </div>
            ) : byYear.length === 0 ? (
                <EmptyState
                    icon={<BookOpen className="h-6 w-6" />}
                    title="Todavía no hay ninguna"
                    description="Abre la del último viaje o la última cena. Cada uno añade su parte, sus fotos y lo que sonaba."
                    action={
                        <button type="button" onClick={openForm} className="btn-primary">
                            <Plus className="h-4 w-4" />
                            Empezar la primera
                        </button>
                    }
                />
            ) : (
                byYear.map(([year, items]) => (
                    <section key={year} aria-label={year}>
                        {byYear.length > 1 ? <h2 className="section-title mb-3 tabular">{year}</h2> : null}
                        <div className="grid gap-x-4 gap-y-7 sm:grid-cols-2">
                            {items.map((item, index) => (
                                <ChronicleTile key={item.id} chronicle={item} wide={index === 0} />
                            ))}
                        </div>
                    </section>
                ))
            )}

            {creating ? <ChronicleForm onClose={() => setParams({}, { replace: true })} onSaved={(id) => navigate(ROUTES.CHRONICLE(id))} /> : null}
        </div>
    )
}

const ChronicleTile: React.FC<{ chronicle: Chronicle; wide: boolean }> = ({ chronicle, wide }) => (
    <Link to={ROUTES.CHRONICLE(chronicle.id)} className={`group block rounded-xl ${wide ? 'sm:col-span-2' : ''}`}>
        <ChronicleCover chronicle={chronicle} className={wide ? 'aspect-[4/5] sm:aspect-[16/9]' : 'aspect-[4/3]'} titleClassName={wide ? 'text-[clamp(2.25rem,11vw,4.25rem)]' : 'text-3xl'} />
        <div className="mt-2.5 flex items-center gap-3">
            <p className="min-w-0 flex-1 truncate text-sm text-gray-400">
                {KIND_LABELS[chronicle.kind]}
                {chronicle.place ? ` en ${chronicle.place}` : ''}, {dateRange(chronicle.starts_on, chronicle.ends_on)}
            </p>
            <span className="flex shrink-0 -space-x-1">
                {(chronicle.authors ?? []).slice(0, 4).map((author) => (
                    <Avatar key={author.id} src={author.avatar_url} name={author.display_name} size="xs" className="ring-2 ring-background" />
                ))}
            </span>
        </div>
    </Link>
)

export default ChroniclesPage

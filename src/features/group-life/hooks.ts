import { useCallback, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@components/ui/Toast'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { debtsService } from '@services/debts.service'
import { applyReaction, applySpin, groupDaysService, MAX_SPINS_PER_DAY } from '@services/group-days.service'
import { useToday } from '@features/group-life/day'
import { computeTribunal } from '@features/group-life/insights'
import type { DailyDrop, DaySource, GameResult, GroupDay, ReactionKind, RouletteSpin } from '@features/group-life/types'
import type { Debt } from '@/types'

type DayResult = { day: GroupDay; source: DaySource }

const dayQueryKey = (groupId: string | null, day: string) => ['group-day', groupId, day] as const

/** Today's document plus its optimistic actions. One read when it opens and at most one a minute on focus. */
export function useGroupDay() {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    const today = useToday()
    const queryClient = useQueryClient()
    const { error: toastError } = useToast()
    const queryKey = useMemo(() => dayQueryKey(groupId, today), [groupId, today])

    const query = useQuery({
        queryKey,
        queryFn: () => groupDaysService.getDay(groupId!, today, userId!),
        enabled: !!groupId && !!userId,
        staleTime: 60_000,
        refetchOnWindowFocus: true,
    })

    /** Shows the change at once. */
    const optimistic = async (change: (day: GroupDay) => GroupDay) => {
        await queryClient.cancelQueries({ queryKey })
        const previous = queryClient.getQueryData<DayResult>(queryKey)
        if (previous) queryClient.setQueryData<DayResult>(queryKey, { ...previous, day: change(previous.day) })
    }
    /** Reloads instead of restoring a snapshot, which would also undo other votes still on their way. */
    const rollback = (title: string) => {
        void queryClient.invalidateQueries({ queryKey })
        toastError(title, 'Comprueba la conexión e inténtalo de nuevo.')
    }

    const drop = useMutation({
        mutationFn: (input: DailyDrop) => groupDaysService.saveDrop(groupId!, today, userId!, input),
        onMutate: (input) => optimistic((day) => ({ ...day, drops: { ...day.drops, [userId!]: input } })),
        onError: () => rollback('No se pudo soltar tu tema'),
    })

    const react = useMutation({
        mutationFn: ({ targetId, reaction }: { targetId: string; reaction: ReactionKind | null }) =>
            groupDaysService.react(groupId!, today, userId!, targetId, reaction),
        onMutate: ({ targetId, reaction }) => optimistic((day) => applyReaction(day, userId!, targetId, reaction)),
        onError: () => rollback('No se pudo guardar tu reacción'),
    })

    const spin = useMutation({
        mutationFn: async (input: RouletteSpin) => {
            // This spin is already counted (optimistic). Past the limit the rules would reject it.
            const mine = queryClient.getQueryData<DayResult>(queryKey)?.day.spins[userId!]?.length ?? 0
            if (mine <= MAX_SPINS_PER_DAY) await groupDaysService.recordSpin(groupId!, today, userId!, input)
        },
        onMutate: (input) => optimistic((day) => applySpin(day, userId!, input)),
        onError: () => rollback('El resultado no se ha guardado en Momentos'),
    })

    const game = useMutation({
        mutationFn: (result: GameResult) => groupDaysService.saveGame(groupId!, today, userId!, result),
        onMutate: (result) => optimistic((day) => ({ ...day, games: { ...day.games, [userId!]: result } })),
        onError: () => rollback('No se pudo guardar tu puntuación'),
    })

    const day = query.data?.day
    return {
        today,
        day,
        source: query.data?.source ?? 'cloud',
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
        myDrop: userId ? day?.drops[userId] : undefined,
        drop,
        react,
        spin,
        game,
        myGame: userId ? day?.games?.[userId] : undefined,
    }
}

/** Closed days of the last month. Kept on the device: at most one query per day. */
export function useGroupHistory() {
    const { groupId } = useActiveGroup()
    const today = useToday()
    return useQuery({
        queryKey: ['group-days', groupId, today],
        queryFn: () => groupDaysService.getHistory(groupId!, today),
        enabled: !!groupId,
        staleTime: Infinity,
    })
}

/**
 * Crown and defaulter of the active group, from the debt list if some page already loaded it.
 * Never downloads anything, so it can be used anywhere (player, profiles).
 */
export function useTribunal() {
    const { groupId } = useActiveGroup()
    const select = useCallback((debts: Debt[]) => computeTribunal(debts), [])
    const { data } = useQuery<Debt[], Error, ReturnType<typeof computeTribunal>>({
        queryKey: ['debts', groupId],
        // Shared cache entry: this must stay the real loader, because invalidating the query may run it.
        queryFn: () => debtsService.getDebts(groupId!),
        enabled: false,
        select,
    })
    return data ?? null
}

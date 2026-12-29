import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { useAuth } from '@hooks/useAuth'
import { chroniclesService } from '@services/chronicles.service'

export function useChronicles() {
    const { userId } = useAuth()
    const { groupId } = useActiveGroup()
    return useQuery({
        queryKey: ['chronicles', groupId],
        queryFn: () => chroniclesService.list(groupId!),
        enabled: !!groupId && !!userId,
        staleTime: 60_000,
    })
}

export function useChronicle(id: string | undefined) {
    const { userId } = useAuth()
    return useQuery({
        queryKey: ['chronicle', id],
        queryFn: () => chroniclesService.get(id!),
        enabled: !!id && !!userId,
        staleTime: 30_000,
    })
}

/** Any change in a story: reloads it and the list. */
export function useChronicleAction<Input>(id: string | undefined, action: (input: Input) => Promise<unknown>) {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: action,
        onSuccess: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ['chronicle', id] }),
                queryClient.invalidateQueries({ queryKey: ['chronicles'] }),
            ]),
    })
}

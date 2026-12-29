import { useQuery } from '@tanstack/react-query'
import { getById } from '@lib/firebase/db'
import { DEMO } from '@lib/demo/flag'
import { useAuth } from '@hooks/useAuth'

/** Whether the signed-in user manages the app (`admins/{uid}`). */
export function useIsAppAdmin(): { isAdmin: boolean; isLoading: boolean } {
    const { userId } = useAuth()
    const { data, isLoading } = useQuery({
        queryKey: ['app-admin', userId],
        queryFn: async () => !DEMO && (await getById('admins', userId!).catch(() => null)) !== null,
        enabled: !!userId,
        staleTime: Infinity,
    })
    return { isAdmin: !!data, isLoading: !!userId && isLoading }
}

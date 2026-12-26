import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useActiveGroup } from '@hooks/useActiveGroup'
import { DEMO } from '@lib/demo/flag'
import { fetchProfilesMap } from '@lib/firebase/db'
import { groupsService } from '@services/groups.service'
import type { Profile } from '@/types'

type Person = Pick<Profile, 'id' | 'display_name' | 'avatar_url'>

/** Names and photos for a few user ids. Goes through the shared profile cache, so known people cost nothing. */
export function usePeople(userIds: string[]) {
    const { groupId } = useActiveGroup()
    const ids = useMemo(() => Array.from(new Set(userIds)).sort(), [userIds])

    const { data } = useQuery({
        queryKey: ['people', groupId, ids.join()],
        queryFn: async (): Promise<Person[]> => {
            if (DEMO) return (await groupsService.getGroupMembers(groupId!)).flatMap((member) => member.profile ?? [])
            return Array.from((await fetchProfilesMap(ids)).values())
        },
        enabled: !!groupId && ids.length > 0,
        staleTime: 30 * 60_000,
        placeholderData: (previous) => previous,
    })

    return useMemo(() => {
        const byId = new Map((data ?? []).map((person) => [person.id, person]))
        return {
            person: (id: string): Person | undefined => byId.get(id),
            firstName: (id: string): string => firstNameOf(byId.get(id)?.display_name),
        }
    }, [data])
}

export const firstNameOf = (name: string | null | undefined): string => name?.trim().split(/\s+/)[0] || 'Alguien'

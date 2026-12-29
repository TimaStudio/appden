import { doc, setDoc, where } from 'firebase/firestore'
import { db } from '@lib/firebase/client'
import { nowIso, queryDocs } from '@lib/firebase/db'
import type { GroupMemberPermission } from '@/types'

type PermissionInput = {
    groupId: string
    userId: string
    updatedBy: string
    canManageDebts: boolean
    canManageMusic: boolean
    canManageFiles: boolean
    canManageMembers: boolean
}

export const debtProService = {
    async listGroupPermissions(groupId: string): Promise<GroupMemberPermission[]> {
        return queryDocs<GroupMemberPermission>('group_member_permissions', where('group_id', '==', groupId))
    },

    async upsertGroupPermission(input: PermissionInput): Promise<GroupMemberPermission> {
        const id = `${input.groupId}_${input.userId}`
        const data = {
            group_id: input.groupId,
            user_id: input.userId,
            can_manage_debts: input.canManageDebts,
            can_manage_music: input.canManageMusic,
            can_manage_files: input.canManageFiles,
            can_manage_members: input.canManageMembers,
            updated_by: input.updatedBy,
            updated_at: nowIso(),
        }
        await setDoc(doc(db, 'group_member_permissions', id), data)
        return { id, ...data }
    },
}

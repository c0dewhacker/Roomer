import type { User } from '@/types'

/**
 * Whether the API will let this user manage a floor. Mirrors its
 * isFloorManagerForFloor: super admins, floor managers of the floor, and
 * building admins of its building, whether the role is direct or via a group.
 */
export function canManageFloor(user: User | null | undefined, floorId?: string | null, buildingId?: string | null): boolean {
  if (!user) return false
  if (user.globalRole === 'SUPER_ADMIN') return true
  const roles = [
    ...(user.resourceRoles ?? []),
    ...(user.groupMemberships ?? []).flatMap((m) => m.group.groupResourceRoles ?? []),
  ]
  return roles.some((r) =>
    (!!floorId && r.scopeType === 'FLOOR' && r.floorId === floorId && r.role === 'FLOOR_MANAGER') ||
    (!!buildingId && r.scopeType === 'BUILDING' && r.buildingId === buildingId && r.role === 'BUILDING_ADMIN'),
  )
}

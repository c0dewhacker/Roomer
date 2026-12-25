import type { Prisma } from '@prisma/client'
import { NotificationType } from '@roomer/shared'
import { getBuildingAdminUserIds, getFloorManagerUserIds } from '../middleware/requireRole.js'
import { resolveRequiresApproval } from './booking.js'
import { prisma } from './prisma.js'
import { enqueueNotification } from './queue.js'

/**
 * The status a booking must start in on this asset. Every path that gives
 * someone a slot (direct booking, waitlist claim, reschedule, an owner
 * offering their desk) has to use this, or it becomes a way around approval.
 */
export async function resolveApprovalGate(
  client: Prisma.TransactionClient,
  assetId: string,
): Promise<{ status: 'CONFIRMED' | 'PENDING_APPROVAL'; approvalExpiresAt: Date | null }> {
  if (!(await resolveRequiresApproval(client, assetId))) return { status: 'CONFIRMED', approvalExpiresAt: null }
  const org = await client.organisation.findFirst({ select: { approvalWindowHours: true } })
  const windowHours = org?.approvalWindowHours ?? 24
  return { status: 'PENDING_APPROVAL', approvalExpiresAt: new Date(Date.now() + windowHours * 60 * 60 * 1000) }
}

/**
 * Ask everyone who can approve a pending booking to review it: super admins,
 * the building's admins and the floor's managers, except the requester.
 */
export async function notifyApprovers(booking: { id: string; assetId: string; userId: string }): Promise<void> {
  const asset = await prisma.asset.findUnique({
    where: { id: booking.assetId },
    select: { floorId: true, floor: { select: { buildingId: true } } },
  })
  const buildingId = asset?.floor?.buildingId
  const [superAdmins, buildingAdminIds, floorManagerIds] = await Promise.all([
    prisma.user.findMany({ where: { globalRole: 'SUPER_ADMIN', accountStatus: 'ACTIVE' }, select: { id: true } }),
    buildingId ? getBuildingAdminUserIds(buildingId) : Promise.resolve([]),
    asset?.floorId ? getFloorManagerUserIds(asset.floorId) : Promise.resolve([]),
  ])
  const approverIds = new Set([...superAdmins.map((a) => a.id), ...buildingAdminIds, ...floorManagerIds])
  approverIds.delete(booking.userId)
  for (const userId of approverIds) {
    await enqueueNotification({ type: NotificationType.BOOKING_PENDING_APPROVAL, userId, bookingId: booking.id })
  }
}

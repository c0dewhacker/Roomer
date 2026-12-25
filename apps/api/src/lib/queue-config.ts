import { NotificationType } from '@roomer/shared'

export const PUSH_ELIGIBLE_TYPES = new Set<NotificationType>([
  NotificationType.QUEUE_PROMOTED,
  NotificationType.BOOKING_REMINDER,
  NotificationType.FLOOR_AVAILABLE,
  NotificationType.BOOKING_TRANSFER_REQUESTED,
  NotificationType.BOOKING_SWAP_REQUESTED,
  NotificationType.QUEUE_CLAIM_EXPIRING,
  NotificationType.BOOKING_PENDING_APPROVAL,
])

export const PUSH_URL_KEYS = ['claimUrl', 'bookingUrl', 'floorUrl', 'queueUrl', 'bookingsUrl'] as const
/** An offer stays open at least this long (or the whole window, if shorter) even when its slot is about to start. */
const MIN_CLAIM_WINDOW_MS = 2 * 60 * 60 * 1000
export const CLAIM_WARNING_WINDOW_MS = 30 * 60 * 1000
export const FLOOR_NOTIFICATION_LOCK_CLASS = 4244

/**
 * When an offered slot must be claimed by: the organisation's claim window, cut
 * short at the slot's start so that a long window can't leave a desk empty
 * while others are still waiting for it.
 */
export function claimDeadlineFor(slot: { wantedStartsAt: Date; wantedEndsAt: Date }, windowHours: number, now = new Date()): Date {
  const windowEnd = now.getTime() + windowHours * 60 * 60 * 1000
  const latest = Math.max(slot.wantedStartsAt.getTime(), now.getTime() + MIN_CLAIM_WINDOW_MS)
  return new Date(Math.min(windowEnd, latest, slot.wantedEndsAt.getTime()))
}

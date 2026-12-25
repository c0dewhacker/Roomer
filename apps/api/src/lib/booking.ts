import { Prisma } from '@prisma/client'
import type { User } from '@prisma/client'
import { toZonedTime } from 'date-fns-tz'
import { GlobalRole } from '@roomer/shared'
import { checkGroupAccess } from '../routes/groups.js'
import { resolveBuildingTimezone, resolveWorkingHours, isWithinWorkingHours, localDateStr } from './timezone.js'

/**
 * Single advisory-lock class shared by EVERY code path that creates a CONFIRMED
 * booking (direct booking, queue claim, recurring series, queue auto-confirm).
 *
 * Previously each path picked its own class (bookings used 1, queue used 2,
 * recurring/auto-confirm used none) which meant concurrent transactions on the
 * same asset did NOT serialise against each other and could both pass their
 * overlap check — producing a double booking. All booking-creating transactions
 * must take this one lock so they are mutually exclusive per asset.
 */
export const ASSET_BOOKING_LOCK_CLASS = 4242

/**
 * Separate lock class for queue-position bookkeeping (counting WAITING entries
 * to assign the next position). This is intentionally distinct from the booking
 * lock: joining a queue does not create a booking, so it need not contend with
 * booking creation.
 */
export const ASSET_QUEUE_LOCK_CLASS = 4243

/**
 * Separate lock class for per-user booking-quota enforcement. ASSET_BOOKING_LOCK_CLASS
 * only serialises requests for the SAME asset — two concurrent bookings by the
 * same user on two DIFFERENT assets don't contend on it at all, so both could
 * pass assertUnderBookingQuota's pre-transaction count before either commits
 * and exceed maxBookingsPerUser. This lock is keyed on userId instead of
 * assetId so any two booking-creating transactions for the same user
 * serialise against each other regardless of which asset each targets.
 *
 * pg_advisory_xact_lock's classid is a single global namespace (not scoped
 * per-file/module), so every advisory lock class in the codebase must be a
 * distinct integer — 4244 is FLOOR_NOTIFICATION_LOCK_CLASS in lib/queue.ts;
 * check there before adding another one here.
 */
export const USER_BOOKING_QUOTA_LOCK_CLASS = 4245

/** Acquire the per-asset advisory lock that serialises booking creation. */
export async function lockAssetForBooking(tx: Prisma.TransactionClient, assetId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ASSET_BOOKING_LOCK_CLASS}, hashtext(${assetId}))`
}

/** Acquire the per-asset advisory lock that serialises queue-position assignment. */
export async function lockAssetForQueue(tx: Prisma.TransactionClient, assetId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ASSET_QUEUE_LOCK_CLASS}, hashtext(${assetId}))`
}

/** Acquire the per-user advisory lock that serialises booking-quota enforcement. */
export async function lockUserForBookingQuota(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${USER_BOOKING_QUOTA_LOCK_CLASS}, hashtext(${userId}))`
}

/**
 * True when a confirmed booking, pending approval, ballot offer, or held
 * manual ballot release overlaps [startsAt, endsAt) for the asset.
 */
export async function hasBlockingOverlap(
  client: Prisma.TransactionClient,
  assetId: string,
  startsAt: Date,
  endsAt: Date,
  excludeBookingId?: string,
): Promise<boolean> {
  const conflict = await client.booking.findFirst({
    where: {
      assetId,
      status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] },
      id: excludeBookingId ? { not: excludeBookingId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  })
  if (conflict) return true
  // A released ballot place awaiting manual approval remains reserved for
  // that run. Its original booking is cancelled but retains the exact slot.
  const releasedBallotPlace = await client.ballotEntry.findFirst({
    where: {
      assetId, releasePending: true,
      booking: { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
    },
    select: { id: true },
  })
  return releasedBallotPlace !== null
}

/**
 * True when this user already holds a CONFIRMED booking overlapping
 * [startsAt, endsAt) somewhere else in the same ZoneGroup as `assetId`.
 * Scoped to this one user, not a cross-user "booking Zone A blocks Zone B for
 * everyone" rule — a ZoneGroup exists to stop one person double-booking
 * across zones meant to be mutually exclusive for them (e.g. a hot-desk zone
 * and its adjacent phone-booth zone), not to reserve zone capacity globally.
 *
 * Must be called under lockUserForBookingQuota (or an equivalent per-user
 * lock) for the check to actually serialise against a concurrent request —
 * see callers.
 */
export async function checkZoneGroupOverlap(
  tx: Prisma.TransactionClient,
  userId: string,
  assetId: string,
  startsAt: Date,
  endsAt: Date,
  excludeBookingId?: string,
): Promise<boolean> {
  const asset = await tx.asset.findUnique({
    where: { id: assetId },
    select: {
      primaryZoneId: true,
      primaryZone: { select: { zoneGroupId: true } },
    },
  })

  const zoneGroupId = asset?.primaryZone?.zoneGroupId
  if (!zoneGroupId) return false

  const conflict = await tx.booking.findFirst({
    where: {
      userId,
      status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] },
      id: excludeBookingId ? { not: excludeBookingId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      asset: {
        primaryZone: { zoneGroupId },
      },
    },
  })
  return conflict !== null
}

/**
 * Detect the Postgres exclusion-constraint violation raised by the
 * `booking_no_overlap` constraint (error code 23P01). This is the durable
 * backstop against double bookings: even if a code path forgets the advisory
 * lock, the database itself refuses overlapping CONFIRMED rows.
 */
export function isOverlapConstraintViolation(err: unknown): boolean {
  const e = err as { code?: string; meta?: { code?: string; message?: string }; message?: string }
  if (e?.code === '23P01' || e?.meta?.code === '23P01') return true
  const msg = e?.message ?? e?.meta?.message
  return typeof msg === 'string' && msg.includes('booking_no_overlap')
}

/**
 * Resolve whether a new booking on this asset requires approval before it's
 * confirmed: zone override → building override → org default. Zone is the
 * most granular level here (unlike QR check-in mode or no-show release,
 * which stop at floor) since approval is naturally a per-team/per-room
 * policy rather than a per-floor one — see #74's feasibility assessment.
 */
export async function resolveRequiresApproval(client: Prisma.TransactionClient, assetId: string): Promise<boolean> {
  const asset = await client.asset.findUnique({
    where: { id: assetId },
    select: {
      primaryZone: { select: { requiresApproval: true } },
      floor: {
        select: {
          building: {
            select: {
              requiresApproval: true,
              organisation: { select: { requiresApproval: true } },
            },
          },
        },
      },
    },
  })
  if (!asset) return false
  return (
    asset.primaryZone?.requiresApproval ??
    asset.floor?.building?.requiresApproval ??
    asset.floor?.building?.organisation?.requiresApproval ??
    false
  )
}

/**
 * A pending occurrence of a recurring series is normally decided together with
 * the rest of the series. One that was confirmed and then moved is its own
 * decision. Only a time change bumps icsSequence, and a pending booking cannot
 * be moved, so a pending booking above 0 was sent back by a reschedule.
 */
export function wasRescheduled(booking: { icsSequence: number }): boolean {
  return booking.icsSequence > 0
}

export type BookabilityResult =
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }

function deny(status: number, code: string, message: string): BookabilityResult {
  return { ok: false, status, code, message }
}

/**
 * True when `startsAt` falls within the org's configured maxAdvanceBookingDays
 * window (or the org has no such cap). Applied to the moment a new booking
 * commitment is created — a direct booking, a reschedule, or the *start* of a
 * recurring series — not to every individual queue-claim, since a claimed slot
 * is bounded by a booking that already passed this check, and not to every
 * occurrence within an already-approved recurring series, which is governed by
 * its own maxRecurringBookingWeeks span instead.
 */
export function isWithinAdvanceBookingWindow(startsAt: Date, maxAdvanceBookingDays: number | null | undefined): boolean {
  if (!maxAdvanceBookingDays) return true
  const now = new Date()
  // End of calendar day N (UTC) — not "N days from now, preserving the
  // current time-of-day", which is what `new Date(); setUTCDate(+N)` computes.
  // That tied the cutoff to whatever second the request happened to be
  // submitted: the identical target slot on day N could be accepted or
  // rejected purely depending on what time of day the *request* was made
  // (e.g. a 9am request rejects a 5pm slot on day N with "cannot be made
  // more than N days in advance"; the same request made at 6pm for the
  // identical slot succeeds) — nothing to do with "N days in advance" as
  // the admin-facing setting/error message promise, which implies a whole
  // calendar day. Deliberately UTC, not the target asset's own building
  // timezone: this is a coarse admin guard rail (unlike working-hours/
  // approval-window precision elsewhere in this file), and threading a
  // per-asset timezone through every one of this function's ~6 call sites
  // (create, reschedule, recurring, queue-claim x2, auto-confirm) isn't
  // worth it for a rail whose whole point is a generous, approximate cap.
  const maxDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + maxAdvanceBookingDays, 23, 59, 59, 999))
  return startsAt <= maxDate
}

/**
 * Rejects a booking whose end has already elapsed — checked on `endsAt`
 * rather than `startsAt` so the everyday "book today, full day" flow (whose
 * default start is today's midnight, already in the past by the time the
 * request lands) keeps working; only a slot that's entirely over by the time
 * it would be created is nonsensical. Recurring series creation has its own
 * equivalent firstDate-in-the-future check in recurring.ts.
 */
export function isNotAlreadyElapsed(endsAt: Date): boolean {
  return endsAt > new Date()
}

/** Rejects a slot chosen by a user that is already over, or starts before today. */
export async function assertNotInPast(
  client: Prisma.TransactionClient,
  assetId: string,
  slot: { startsAt: Date; endsAt: Date },
  // Shortening a multi-day booking already under way keeps its past start.
  currentStart?: Date,
): Promise<BookabilityResult> {
  if (!isNotAlreadyElapsed(slot.endsAt)) return deny(400, 'ALREADY_ELAPSED', 'This time slot has already passed')
  if (slot.startsAt.getTime() === currentStart?.getTime()) return { ok: true }
  const asset = await client.asset.findUnique({ where: { id: assetId }, select: { floor: { select: { buildingId: true } } } })
  const timeZone = await resolveBuildingTimezone(client, asset?.floor?.buildingId)
  // Earlier today is fine: that is how someone books the rest of a full day.
  if (localDateStr(slot.startsAt, timeZone) < localDateStr(new Date(), timeZone)) {
    return deny(400, 'STARTS_IN_PAST', 'Bookings cannot start before today')
  }
  return { ok: true }
}

/**
 * Applies maxAdvanceBookingDays to both ends of a single booking. Limiting the
 * end as well is what caps its length. The end gets one extra day so a booking
 * that starts on the last allowed day can run past midnight.
 */
export async function assertWithinAdvanceWindow(
  client: Prisma.TransactionClient,
  user: Pick<User, 'globalRole'>,
  slot: { startsAt: Date; endsAt: Date },
): Promise<BookabilityResult> {
  if (user.globalRole === GlobalRole.SUPER_ADMIN) return { ok: true }
  const org = await client.organisation.findFirst({ select: { maxAdvanceBookingDays: true } })
  const days = org?.maxAdvanceBookingDays
  if (!days) return { ok: true }
  if (!isWithinAdvanceBookingWindow(slot.startsAt, days)) {
    return deny(400, 'MAX_ADVANCE_EXCEEDED', `Bookings cannot be made more than ${days} days in advance`)
  }
  if (!isWithinAdvanceBookingWindow(slot.endsAt, days + 1)) {
    return deny(400, 'BOOKING_TOO_LONG', `Bookings must end within the next ${days} days`)
  }
  return { ok: true }
}

/**
 * Rejects a new booking or recurring series once the user already holds
 * maxBookingsPerUser active, not-yet-ended ones. A recurring series counts as
 * one however many occurrences it has: counting each would reject nearly every
 * series outright under the default limit of 5, and leave its owner unable to
 * book anything else. Its length is capped by maxRecurringBookingWeeks.
 *
 * Guest bookings (guestName set — see #79) are excluded from both the count
 * and the check itself: maxBookingsPerUser caps how many desks a person is
 * personally occupying, not how many visitors they can host, so hosting
 * guests shouldn't eat into — or be capped by — that personal quota.
 */
export async function assertUnderBookingQuota(
  client: Prisma.TransactionClient,
  userId: string,
  isSuperAdmin: boolean,
  isGuestBooking = false,
): Promise<BookabilityResult> {
  if (isSuperAdmin || isGuestBooking) return { ok: true }
  const org = await client.organisation.findFirst({ select: { maxBookingsPerUser: true } })
  if (!org?.maxBookingsPerUser) return { ok: true }
  const active = await client.booking.groupBy({
    by: ['recurringRuleId'],
    where: { userId, status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] }, endsAt: { gt: new Date() }, guestName: null },
    _count: true,
  })
  const activeCount = active.reduce((sum, group) => sum + (group.recurringRuleId ? 1 : group._count), 0)
  if (activeCount >= org.maxBookingsPerUser) {
    return deny(409, 'MAX_BOOKINGS_EXCEEDED', `You already have ${org.maxBookingsPerUser} active bookings, the maximum allowed`)
  }
  return { ok: true }
}

/**
 * Central authorization gate for booking an asset. Every booking-creating path
 * (direct, queue join, queue claim, recurring) must funnel through this so the
 * bookable / disabled / restricted-allow-list / assigned / group-access rules
 * are enforced consistently. Previously these checks were copy-pasted per route
 * and had drifted — notably the queue path skipped the restricted/assigned gates
 * entirely, letting users obtain bookings they were not permitted to make.
 *
 * Note: this does NOT check time-slot overlap (use hasBlockingOverlap for that)
 * because the queue-join path intentionally targets currently-booked slots.
 */
/**
 * True when every LOCAL calendar day (in the asset's building timezone — see
 * #72) the [startsAt, endsAt] booking spans falls on a weekday the assigned
 * owner has marked as recurringly available. Returns false when there are no
 * rules.
 */
async function isCoveredByAvailabilityRules(
  client: Prisma.TransactionClient,
  assetId: string,
  startsAt: Date,
  endsAt: Date,
  timeZone: string,
): Promise<boolean> {
  const rules = await client.assetAvailabilityRule.findMany({ where: { assetId }, select: { weekday: true } })
  if (rules.length === 0) return false
  const allowed = new Set(rules.map((r) => r.weekday))

  // toZonedTime shifts the instant so *native* (non-UTC) getters read back
  // the target zone's wall-clock components regardless of the server
  // process's own system timezone — same trick isWithinWorkingHours already
  // uses. Never read the result via UTC getters or its raw .getTime(): both
  // would silently reintroduce the server/UTC-timezone dependency this fix
  // removes (this is exactly the bug that shipped originally — a UTC-anchored
  // cursor read via getUTCDay()).
  const ONE_DAY_MS = 24 * 60 * 60 * 1000
  const localStart = toZonedTime(startsAt, timeZone)
  const localEnd = toZonedTime(endsAt, timeZone)
  const startDay = Date.UTC(localStart.getFullYear(), localStart.getMonth(), localStart.getDate())
  const endDay = Date.UTC(localEnd.getFullYear(), localEnd.getMonth(), localEnd.getDate())
  // Matches the original half-open [startsAt, endsAt) semantics: a booking
  // whose endsAt lands exactly on a local day's midnight uses none of that
  // day's time, so it must not require that day to be in the allowed set.
  const endsAtLocalMidnight = localEnd.getHours() === 0 && localEnd.getMinutes() === 0 && localEnd.getSeconds() === 0 && localEnd.getMilliseconds() === 0
  const lastDayToCheck = endsAtLocalMidnight ? endDay - ONE_DAY_MS : endDay

  for (let cursor = startDay; cursor <= lastDayToCheck; cursor += ONE_DAY_MS) {
    if (!allowed.has(new Date(cursor).getUTCDay())) return false
  }
  return true
}

export async function assertBookable(
  client: Prisma.TransactionClient,
  user: Pick<User, 'id' | 'globalRole'>,
  assetId: string,
  startsAt: Date,
  endsAt: Date,
): Promise<BookabilityResult> {
  const asset = await client.asset.findUnique({
    where: { id: assetId },
    include: {
      allowList: { select: { userId: true } },
      userAssignments: { select: { userId: true } },
      floor: { select: { id: true, buildingId: true } },
    },
  })

  if (!asset) return deny(404, 'NOT_FOUND', 'Asset not found')
  if (!asset.isBookable) return deny(409, 'ASSET_NOT_BOOKABLE', 'Asset is not bookable')
  if (asset.bookingStatus === 'DISABLED') return deny(409, 'ASSET_DISABLED', 'Asset is disabled')

  const isSuperAdmin = user.globalRole === GlobalRole.SUPER_ADMIN
  // Resolved once and reused below (availability-rule weekday check, working-
  // hours check) — handles a floor-less asset (buildingId undefined) via its
  // own org-default fallback.
  const timeZone = await resolveBuildingTimezone(client, asset.floor?.buildingId)

  if (asset.bookingStatus === 'RESTRICTED' && !isSuperAdmin) {
    const onList = asset.allowList.some((e) => e.userId === user.id)
    const isAssigned = asset.userAssignments.some((ua) => ua.userId === user.id)
    if (!onList && !isAssigned) {
      return deny(403, 'NOT_ON_ALLOW_LIST', 'You are not on the allow list for this asset')
    }
  }

  if (asset.bookingStatus === 'ASSIGNED' && !isSuperAdmin) {
    const isAssignedUser = asset.userAssignments.some((ua) => ua.userId === user.id)
    if (!isAssignedUser) {
      // A non-assigned user may book if the owner has offered the desk for this
      // exact time via a one-off window, OR every calendar day the booking spans
      // falls on a weekday the owner has marked as recurringly available.
      const window = await client.assetAvailabilityWindow.findFirst({
        where: { assetId, startsAt: { lte: startsAt }, endsAt: { gte: endsAt } },
      })
      if (!window && !(await isCoveredByAvailabilityRules(client, assetId, startsAt, endsAt, timeZone))) {
        return deny(403, 'ASSET_ASSIGNED', 'This asset is permanently assigned to another user')
      }
    }
  }

  if (!isSuperAdmin && asset.floor) {
    const allowed = await checkGroupAccess(user.id, asset.floor.buildingId, asset.floor.id)
    if (!allowed) {
      return deny(403, 'GROUP_ACCESS_DENIED', 'Your group does not have access to this building or floor')
    }
  }

  // Working-hours enforcement is an org-wide on/off switch (see #72) — the
  // window itself may be configured even while enforcement is off, so this
  // only blocks anything once an admin has actually turned it on.
  // SUPER_ADMIN is exempt, same as every other bookability gate above.
  if (!isSuperAdmin && asset.floor) {
    const hours = await resolveWorkingHours(client, asset.floor.buildingId)
    if (hours.enforce) {
      if (!isWithinWorkingHours(startsAt, endsAt, timeZone, hours.start, hours.end)) {
        return deny(400, 'OUTSIDE_WORKING_HOURS', `This booking falls outside the configured working hours (${hours.start}–${hours.end})`)
      }
    }
  }

  return { ok: true }
}

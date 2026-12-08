import { prisma } from './prisma.js'
import { NotificationType } from '@roomer/shared'
import { lockAssetForBooking, hasBlockingOverlap, isOverlapConstraintViolation } from './booking.js'
import { resolveBuildingTimezone, zonedWallClockToUtc, localDateStr } from './timezone.js'
import { checkGroupAccess } from '../routes/groups.js'
import { enqueueNotification, promoteNextQueueEntry, fanOutFloorAvailable, getBoss, drainNotificationOutbox } from './queue.js'
import { dispatchWebhook } from './webhook.js'
import { recordAuditLog } from './audit.js'
import { getManagedBuildingIds, getManagedFloorIds } from '../middleware/requireRole.js'
import { Client } from 'pg'
import { env } from '../env.js'

// Sentinel used to force a transaction rollback when a guarded updateMany
// (status-conditioned write) matches 0 rows — thrown, never surfaced to a
// caller, so both halves of a paired write roll back together instead of
// leaving one committed and the other not.
class BallotClaimLostError extends Error {}

async function ballotAdminIds(
  ballot: { buildingIds: string[]; floorIds: string[]; scopeAllBuildings: boolean },
): Promise<string[]> {
  const candidates = await prisma.user.findMany({
    where: {
      accountStatus: 'ACTIVE',
      OR: [
        { globalRole: 'SUPER_ADMIN' },
        { resourceRoles: { some: {} } },
        { groupMemberships: { some: { group: { groupResourceRoles: { some: {} } } } } },
      ],
    },
    select: { id: true, globalRole: true },
  })
  const ids: string[] = []
  for (const user of candidates) {
    if (user.globalRole !== 'SUPER_ADMIN') {
      if (ballot.scopeAllBuildings || (ballot.buildingIds.length === 0 && ballot.floorIds.length === 0)) continue
      const [buildings, floors] = await Promise.all([getManagedBuildingIds(user.id), getManagedFloorIds(user.id)])
      if (!ballot.buildingIds.every((id) => buildings.includes(id)) || !ballot.floorIds.every((id) => floors.includes(id))) continue
    }
    ids.push(user.id)
  }
  return ids
}

/**
 * The asset pool a Ballot draws from: every bookable, currently-open asset
 * on any of its scoped floors, plus every floor of any of its scoped
 * buildings, optionally narrowed by assetCategoryIds. Deliberately scoped to
 * bookingStatus 'OPEN' only — RESTRICTED (allow-list gated) and ASSIGNED
 * assets are excluded outright rather than trying to respect their
 * per-user rules in a blind random draw, and DISABLED is never bookable
 * anyway. This is exactly the "assets that can't be assigned in the ballot"
 * exclusion the feature was asked for.
 */
export async function resolveBallotAssetPool(ballot: {
  buildingIds: string[]
  floorIds: string[]
  scopeAllBuildings: boolean
  assetCategoryIds: string[]
}): Promise<Array<{ id: string; floorId: string; buildingId: string }>> {
  if (!ballot.scopeAllBuildings && ballot.buildingIds.length === 0 && ballot.floorIds.length === 0) return []

  const assets = await prisma.asset.findMany({
    where: {
      isBookable: true,
      bookingStatus: 'OPEN',
      ...(ballot.assetCategoryIds.length > 0 ? { categoryId: { in: ballot.assetCategoryIds } } : {}),
      // scopeAllBuildings ignores buildingIds/floorIds entirely and pulls
      // every floor org-wide — unlike the explicit lists (a snapshot frozen
      // at ballot-creation time), this stays current automatically as
      // buildings/floors are added later, with no `floor: {...}` filter at
      // all needed to express "everything".
      ...(ballot.scopeAllBuildings ? {} : {
        floor: {
          OR: [
            ...(ballot.floorIds.length > 0 ? [{ id: { in: ballot.floorIds } }] : []),
            ...(ballot.buildingIds.length > 0 ? [{ buildingId: { in: ballot.buildingIds } }] : []),
          ],
        },
      }),
    },
    select: { id: true, floorId: true, floor: { select: { buildingId: true } } },
  })

  return assets
    .filter((a): a is typeof a & { floorId: string } => !!a.floorId)
    .map((a) => ({ id: a.id, floorId: a.floorId!, buildingId: a.floor!.buildingId }))
}

/** Fisher-Yates shuffle — not cryptographically secure, which a fairness lottery doesn't need. */
function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Weighted-random draw order (without replacement): repeatedly picks one
 * remaining item with probability proportional to its weight — the
 * intuitive "drawing tickets from a hat, more tickets for a higher weight"
 * model of a weighted lottery. A higher weight improves an entrant's odds
 * of an earlier pick (and therefore of getting an asset before the pool
 * runs out), it never guarantees one — everyone with weight > 0 always has
 * some chance. Reduces to an unweighted uniform shuffle when every weight
 * is equal (see runDrawForRun — this is always used, with weight 1 for
 * everyone when ballot weighting is disabled org-wide, rather than
 * branching between this and plain shuffle()).
 *
 * O(n²) — entrant counts for a single ballot run are realistically tens,
 * not thousands, so this trades a little extra CPU for an implementation
 * that's obviously correct and easy to verify, over a more clever O(n log n)
 * weighted-reservoir algorithm.
 */
function weightedShuffle<T>(items: Array<{ item: T; weight: number }>): T[] {
  const pool = [...items]
  const result: T[] = []
  while (pool.length > 0) {
    const total = pool.reduce((sum, p) => sum + p.weight, 0)
    let r = Math.random() * total
    let idx = pool.length - 1
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight
      if (r <= 0) { idx = i; break }
    }
    result.push(pool[idx].item)
    pool.splice(idx, 1)
  }
  return result
}

/**
 * Reset a user's ballot-loss streak to 0 on a win — PER_BALLOT (the
 * default) resets only this ballot's streak in BallotUserStreak; GLOBAL
 * resets the single org-wide counter on User, which any ballot win resets
 * regardless of which ballot. See the schema comments on BallotUserStreak/
 * User.ballotConsecutiveLosses for why these are two separate storage
 * locations rather than one nullable-scoped table.
 */
async function resetBallotStreak(userId: string, ballotId: string, scope: 'PER_BALLOT' | 'GLOBAL'): Promise<void> {
  if (scope === 'GLOBAL') {
    await prisma.user.update({ where: { id: userId }, data: { ballotConsecutiveLosses: 0 } })
  } else {
    await prisma.ballotUserStreak.upsert({
      where: { ballotId_userId: { ballotId, userId } },
      update: { consecutiveLosses: 0 },
      create: { ballotId, userId, consecutiveLosses: 0 },
    })
  }
}

/**
 * Increment a user's ballot-loss streak on a loss — uncapped in storage
 * (informational — "you've lost 8 times in a row" stays meaningful even
 * past the point it stops improving your odds); only the weight calculation
 * in runDrawForRun clamps to Organisation.ballotWeightCapStreak, so one very
 * unlucky streak can't eventually dominate every future draw.
 */
async function incrementBallotStreak(userId: string, ballotId: string, scope: 'PER_BALLOT' | 'GLOBAL'): Promise<void> {
  if (scope === 'GLOBAL') {
    await prisma.user.update({ where: { id: userId }, data: { ballotConsecutiveLosses: { increment: 1 } } })
  } else {
    await prisma.ballotUserStreak.upsert({
      where: { ballotId_userId: { ballotId, userId } },
      update: { consecutiveLosses: { increment: 1 } },
      create: { ballotId, userId, consecutiveLosses: 1 },
    })
  }
}

/** Extracts the UTC calendar-date components stored in a "date-only" DateTime column (see BallotRun.slotStartsAt/EndsAt). */
function dateParts(d: Date): { year: number; month: number; day: number } {
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

/** Resolves a BallotRun's slot into the real UTC instant for one specific asset, timezone-aware (see #72). */
async function resolveSlotInstants(
  run: { slotStartsAt: Date; slotEndsAt: Date },
  ballot: { slotStartTime: string; slotEndTime: string },
  buildingId: string,
): Promise<{ startsAt: Date; endsAt: Date }> {
  const timeZone = await resolveBuildingTimezone(prisma, buildingId)
  const [startH, startM] = ballot.slotStartTime.split(':').map(Number)
  const [endH, endM] = ballot.slotEndTime.split(':').map(Number)
  const startParts = dateParts(run.slotStartsAt)
  const endParts = dateParts(run.slotEndsAt)
  return {
    startsAt: zonedWallClockToUtc(startParts.year, startParts.month, startParts.day, startH, startM, timeZone),
    endsAt: zonedWallClockToUtc(endParts.year, endParts.month, endParts.day, endH, endM, timeZone),
  }
}

/**
 * Attempts to assign `userId` the given asset for the run's slot, creating a
 * real CONFIRMED booking through the same advisory-locked, overlap-checked
 * path every other booking-creating flow uses — a ballot can never
 * double-book. Bypasses the approval workflow (#74), booking quota, and
 * working-hours enforcement entirely: the draw itself is the decision, not
 * a request subject to further gating (see #159's confirmed design).
 * Returns the created booking id, or null if the asset turned out to
 * already be taken (a real race against ordinary booking activity — the
 * caller should try the next asset in the pool for this user).
 */
async function tryAssign(
  userId: string,
  asset: { id: string; floorId: string; buildingId: string },
  run: { slotStartsAt: Date; slotEndsAt: Date },
  ballot: { slotStartTime: string; slotEndTime: string },
): Promise<{ bookingId: string; startsAt: Date; endsAt: Date } | null> {
  const { startsAt, endsAt } = await resolveSlotInstants(run, ballot, asset.buildingId)

  try {
    const booking = await prisma.$transaction(async (tx) => {
      await lockAssetForBooking(tx, asset.id)
      if (await hasBlockingOverlap(tx, asset.id, startsAt, endsAt)) return null
      return tx.booking.create({
        data: { userId, assetId: asset.id, startsAt, endsAt, status: 'CONFIRMED' },
      })
    })
    if (!booking) return null
    return { bookingId: booking.id, startsAt, endsAt }
  } catch (err) {
    // Database-level backstop (booking_no_overlap) — same as any other
    // booking-creating path, treat as "this asset just became unavailable".
    if (isOverlapConstraintViolation(err)) return null
    throw err
  }
}

/**
 * Runs the draw for one BallotRun: every ENTERED entry is matched, in
 * random order, against the ballot's asset pool (also access-rechecked —
 * time may have passed since the user entered). Winners get a real
 * CONFIRMED booking + BALLOT_WON notification; everyone left over joins a
 * waitlist in the same weighted draw order and is notified of their position.
 * Safe to call more than once: a DRAWN run with ENTERED rows was interrupted
 * and is resumed under the same cross-process lock.
 */
export async function runDrawForRun(runId: string, actorId: string | null = null): Promise<void> {
  const lockClient = new Client({ connectionString: env.DATABASE_URL })
  await lockClient.connect()
  let hasLock = false
  try {
  const lock = await lockClient.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1, hashtext($2)) AS locked', [4250, runId])
  hasLock = lock.rows[0]?.locked ?? false
  if (!hasLock) return
  const run = await prisma.ballotRun.findUnique({
    where: { id: runId },
    include: { ballot: true, entries: { where: { status: 'ENTERED' } } },
  })
  if (!run || (run.status !== 'OPEN' && run.status !== 'DRAWN') || (run.status === 'DRAWN' && run.entries.length === 0)) return

  // Mark DRAWN before assigning entries. The session advisory lock prevents
  // a concurrent worker from processing the same run, including recovery.
  if (run.status === 'OPEN') {
    const claimed = await prisma.ballotRun.updateMany({
      where: { id: runId, status: 'OPEN' },
      data: { status: 'DRAWN', drawnAt: new Date() },
    })
    if (claimed.count === 0) return
  }

  try {
  const pool = await resolveBallotAssetPool(run.ballot)
  // Mutable — assets are only ever spliced out when genuinely gone (won by
  // someone, or raced away by ordinary booking activity), never just because
  // one entrant lacked access to them. A shared read cursor that only ever
  // advanced would permanently discard an asset the moment any entrant
  // skipped it for lacking access, denying it to every later entrant even
  // though it was never actually assigned to anyone.
  const availableAssets = shuffle(pool)

  // Weighted-priority draw order (see #270): an entrant who's lost recent
  // ballots gets a better-than-even chance this time, so nobody can lose the
  // same recurring ballot indefinitely with no improving odds. Off by
  // default — weight 1 for everyone reduces weightedShuffle to a plain
  // uniform shuffle, identical to the original unweighted behaviour.
  const org = await prisma.organisation.findFirst({
    select: { ballotWeightingEnabled: true, ballotWeightIncrement: true, ballotWeightCapStreak: true, ballotWeightScope: true },
  })
  const weightingEnabled = org?.ballotWeightingEnabled ?? false

  // Each entrant's current streak, read fresh right before the draw — from
  // the per-ballot table or the org-wide per-user counter depending on
  // Organisation.ballotWeightScope.
  const streakByUserId = new Map<string, number>()
  if (weightingEnabled && run.entries.length > 0) {
    if (org!.ballotWeightScope === 'GLOBAL') {
      const users = await prisma.user.findMany({
        where: { id: { in: run.entries.map((e) => e.userId) } },
        select: { id: true, ballotConsecutiveLosses: true },
      })
      for (const u of users) streakByUserId.set(u.id, u.ballotConsecutiveLosses)
    } else {
      const streaks = await prisma.ballotUserStreak.findMany({
        where: { ballotId: run.ballotId, userId: { in: run.entries.map((e) => e.userId) } },
        select: { userId: true, consecutiveLosses: true },
      })
      for (const s of streaks) streakByUserId.set(s.userId, s.consecutiveLosses)
    }
  }
  const weightFor = (userId: string): number => {
    if (!weightingEnabled) return 1
    const streak = Math.min(streakByUserId.get(userId) ?? 0, org!.ballotWeightCapStreak)
    return 1 + streak * org!.ballotWeightIncrement
  }

  const shuffledEntries = run.entries.every((entry) => entry.drawOrder !== null)
    ? [...run.entries].sort((a, b) => a.drawOrder! - b.drawOrder!)
    : weightedShuffle(run.entries.map((entry) => ({ item: entry, weight: weightFor(entry.userId) })))

  if (run.entries.some((entry) => entry.drawOrder === null)) {
    const existingMax = await prisma.ballotEntry.findFirst({ where: { runId, drawOrder: { not: null } }, orderBy: { drawOrder: 'desc' }, select: { drawOrder: true } })
    const offset = existingMax?.drawOrder ?? 0
    await prisma.$transaction(async (tx) => {
      for (const [index, entry] of shuffledEntries.entries()) {
        if (entry.drawOrder !== null) continue
        await tx.ballotEntry.updateMany({ where: { id: entry.id, status: 'ENTERED' }, data: { drawOrder: offset + index + 1 } })
      }
    }, { timeout: 300_000 })
  }

  let wonCount = 0
  let lostCount = 0
  const lastWaitlisted = await prisma.ballotEntry.findFirst({
    where: { runId, waitlistPosition: { not: null } },
    orderBy: { waitlistPosition: 'desc' },
    select: { waitlistPosition: true },
  })
  let waitlistPosition = lastWaitlisted?.waitlistPosition ?? 0
  for (const entry of shuffledEntries) {
    // Re-check access — the user's group/role access may have changed
    // between entering and the draw closing.
    let assigned: { bookingId: string; startsAt: Date; endsAt: Date } | null = null
    for (let i = 0; i < availableAssets.length; i++) {
      const candidate = availableAssets[i]
      const hasAccess = await checkGroupAccess(entry.userId, candidate.buildingId, candidate.floorId)
      if (!hasAccess) continue
      const result = await tryAssign(entry.userId, candidate, run, run.ballot)
      if (result) {
        // Guarded on status: 'ENTERED', not a bare update-by-id — a user can
        // withdraw (DELETE /runs/:runId/enter) while this draw is mid-flight
        // (checkGroupAccess + tryAssign above are both real await points),
        // which deletes the row outright. An unconditional update would
        // throw "record not found" here, aborting the ENTIRE draw loop
        // (every entrant not yet processed is left stuck at ENTERED forever,
        // since the run itself is already irreversibly marked DRAWN above).
        // updateMany never throws for a missing row — it just reports 0
        // matched — so a mid-draw withdrawal degrades to "this one entrant's
        // win is discarded" instead of "the whole run's draw crashes".
        const claimed = await prisma.ballotEntry.updateMany({
          where: { id: entry.id, status: 'ENTERED' },
          data: { status: 'WON', assetId: candidate.id, bookingId: result.bookingId },
        })
        if (claimed.count === 0) {
          // Withdrew mid-draw — the booking tryAssign just created is now
          // orphaned from ballot bookkeeping (nothing points to it), so
          // cancel it rather than leaving a stray CONFIRMED booking nobody's
          // entry references. `assigned` stays null and the asset stays in
          // the pool (never spliced out below): this entrant's own entry is
          // gone, so the waitlist fallback after this loop safely no-ops
          // too (guarded the same way, see below) rather than counting a
          // withdrawn entrant as having lost, and the asset they would have
          // won is still free for the next entrant in this same draw.
          await prisma.booking.update({ where: { id: result.bookingId }, data: { status: 'CANCELLED' } })
          break
        }
        assigned = result
        availableAssets.splice(i, 1)
        dispatchWebhook('booking.created', { id: result.bookingId, userId: entry.userId, assetId: candidate.id, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
        await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
        // Only touched when weighting is actually enabled — a losing streak
        // accrued while weighting was off (and therefore never affected any
        // draw) shouldn't need an explicit reset write it never needed in
        // the first place, and if weighting is later re-enabled it should
        // start counting losses from that point on, not from whatever state
        // a stale row happened to be left in.
        if (weightingEnabled) await resetBallotStreak(entry.userId, run.ballotId, org!.ballotWeightScope)
        wonCount++
        break
      }
      // Asset was taken by something else in the meantime — remove it for
      // everyone (it's genuinely gone), then re-check this same index (now
      // the next candidate) before moving on.
      availableAssets.splice(i, 1)
      i--
    }
    if (!assigned) {
      // Guarded on status: 'ENTERED', same reasoning as the WON write above
      // — a withdrawal (DELETE /runs/:runId/enter) deletes the row outright,
      // and an unconditional update would throw and abort the whole draw.
      // A count of 0 here means the entrant withdrew before ever being
      // reached for a candidate asset; correctly skip the notification and
      // streak increment for someone who's no longer actually entered.
      const claimed = await prisma.ballotEntry.updateMany({ where: { id: entry.id, status: 'ENTERED' }, data: { status: 'WAITLISTED', waitlistPosition: waitlistPosition + 1 } })
      if (claimed.count > 0) {
        waitlistPosition++
        await enqueueNotification({ type: NotificationType.BALLOT_LOST, userId: entry.userId, ballotEntryId: entry.id })
        if (weightingEnabled) await incrementBallotStreak(entry.userId, run.ballotId, org!.ballotWeightScope)
        lostCount++
      }
    }
  }

  // One summary row for the whole draw, not one per entrant — actorId is
  // null when the hourly cron (handleBallotDraw) triggers this, or the
  // admin's own id when a manual force-draw (POST /runs/:runId/draw) does.
  await recordAuditLog(prisma, {
    actorId,
    action: 'ballot_run.drawn',
    resourceType: 'BallotRun',
    resourceId: runId,
    before: { status: 'OPEN' },
    after: { status: 'DRAWN', entrants: shuffledEntries.length, wonCount, lostCount },
  })

  process.stdout.write(JSON.stringify({ level: 'info', msg: '[ballot] Drew run', runId, entrants: shuffledEntries.length }) + '\n')
  } catch (err) {
    // Entries already resolved are skipped on retry. Restore OPEN so the cron
    // can process any remaining ENTERED entries after a transient failure.
    await prisma.ballotRun.updateMany({ where: { id: runId, status: 'DRAWN' }, data: { status: 'OPEN', drawnAt: null } })
    throw err
  }
  } finally {
    if (hasLock) await lockClient.query('SELECT pg_advisory_unlock($1, hashtext($2))', [4250, runId])
    await lockClient.end()
  }
}

/**
 * Releases a WON entry and offers its asset to the first eligible person in
 * the original draw's waitlist order. Admin revocation uses the same path.
 * If no waitlisted entrant can take it, normal booking/queueing resumes.
 */
export async function declineBallotEntry(entryId: string, userId: string, admin = false): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({
    where: { id: entryId },
    include: { booking: true, run: { include: { ballot: true } } },
  })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Entry not found' }
  if (!admin && entry.userId !== userId) return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Not your entry' }
  if (entry.status !== 'WON' || !entry.booking || !entry.assetId) {
    return { ok: false, status: 409, code: 'NOT_WON', message: 'This entry has no active assignment to decline' }
  }

  const booking = entry.booking
  const assetId = entry.assetId
  const adminIds = await ballotAdminIds(entry.run.ballot)

  // Guarded on status (status: 'CONFIRMED' / 'WON'), not a bare update-by-id
  // — the entry.status !== 'WON' check above reads via a plain findUnique
  // with no lock, so a double-click (or a client retry) sending two
  // concurrent decline requests would otherwise both pass that check, both
  // "succeed" here (an unconditional update is idempotent, so neither
  // errors), and both go on to run the waitlist promotion below for
  // what both requests believe is the same just-freed slot — the second
  // one's promoteNextQueueEntry call would hand the desk to a SECOND,
  // different queue entrant for a slot that was already freed and promoted
  // once by the first request.
  // Both writes must either land together or not at all — returning a plain
  // boolean from the transaction callback would let the booking-cancel
  // write commit even when the entry-claim half loses the race (Prisma only
  // rolls back on a thrown error, not on a falsy return value), leaving a
  // real booking cancelled with nothing to show for it. Throwing on a lost
  // claim forces both updateMany calls to roll back together.
  const claimed = await prisma.$transaction(async (tx) => {
    await lockAssetForBooking(tx, assetId)
    const bookingClaimed = await tx.booking.updateMany({ where: { id: booking.id, userId: entry.userId, status: 'CONFIRMED' }, data: { status: 'CANCELLED' } })
    const entryClaimed = await tx.ballotEntry.updateMany({ where: { id: entry.id, status: 'WON' }, data: { status: admin ? 'REVOKED' : 'DECLINED' } })
    if (bookingClaimed.count === 0 || entryClaimed.count === 0) {
      throw new BallotClaimLostError()
    }
    if (!entry.run.ballot.autoPromoteWaitlist && booking.endsAt > new Date()) {
      await tx.ballotRelease.create({ data: { runId: entry.runId, assetId, startsAt: booking.startsAt, endsAt: booking.endsAt } })
    }
    if (adminIds.length > 0) {
      await tx.notificationOutbox.createMany({ data: adminIds.map((adminId) => ({
        payload: { type: NotificationType.BALLOT_PLACE_RELEASED, userId: adminId, ballotEntryId: entry.id, requiresApproval: !entry.run.ballot.autoPromoteWaitlist },
      })) })
    }
    return true
  }).catch((err) => {
    if (err instanceof BallotClaimLostError) return false
    throw err
  })
  if (!claimed) {
    return { ok: false, status: 409, code: 'ALREADY_RESOLVED', message: 'This entry has already been declined or resolved' }
  }
  dispatchWebhook('booking.cancelled', { id: booking.id, userId: entry.userId, assetId }).catch(() => {})
  await recordAuditLog(prisma, {
    actorId: userId,
    action: admin ? 'ballot_entry.revoked' : 'ballot_entry.declined',
    resourceType: 'BallotEntry',
    resourceId: entryId,
    before: { status: 'WON', assetId, bookingId: booking.id },
    after: { status: admin ? 'REVOKED' : 'DECLINED' },
  })
  if (admin) {
    await enqueueNotification({ type: NotificationType.BOOKING_CANCELLED_BY_ADMIN, userId: entry.userId, bookingId: booking.id })
  }
  await drainNotificationOutbox().catch((err) => {
    process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Admin alerts queued for retry', entryId, err: String(err) }) + '\n')
  })

  // Offer the exact freed asset in the original draw's waitlist order.
  const waitlisted = await prisma.ballotEntry.findMany({
    where: { runId: entry.runId, status: 'WAITLISTED' },
    orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  })
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, select: { id: true, floorId: true, floor: { select: { buildingId: true } } } })

  let promoted = false
  if (entry.run.ballot.autoPromoteWaitlist && asset?.floorId && asset.floor && booking.endsAt > new Date()) {
    for (const candidate of waitlisted) {
      const hasAccess = await checkGroupAccess(candidate.userId, asset.floor.buildingId, asset.floorId)
      if (!hasAccess) continue
      const result = await tryAssign(
        candidate.userId,
        { id: asset.id, floorId: asset.floorId, buildingId: asset.floor.buildingId },
        entry.run,
        entry.run.ballot,
      )
      if (result) {
        // Atomically claim this entry (WAITLISTED -> WON) rather than an
        // unconditional update — two declines on the same run racing to
        // promote could otherwise both pick the same person for their
        // own (different) freed asset, since ballotEntry is unique per
        // (runId, userId): the second update would silently overwrite the
        // first, leaving that user with two real overlapping bookings but
        // only one of them reflected in their ballot entry. The `count`
        // check below means only the decline that gets here first for this
        // specific entrant actually wins the claim; the other continues to
        // its next candidate.
        const claimed = await prisma.ballotEntry.updateMany({
          where: { id: candidate.id, status: 'WAITLISTED' },
          data: { status: 'WON', assetId: asset.id, bookingId: result.bookingId },
        })
        if (claimed.count === 0) {
          // Lost the race for this candidate — the booking we just created
          // for them is now orphaned from ballot bookkeeping; cancel it
          // and fall through to try the next entrant instead of leaving a
          // stray confirmed booking nobody's entry points to.
          await prisma.booking.update({ where: { id: result.bookingId }, data: { status: 'CANCELLED' } })
          continue
        }
        dispatchWebhook('booking.created', { id: result.bookingId, userId: candidate.userId, assetId: asset.id, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
        await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: candidate.userId, ballotEntryId: candidate.id })
        const org = await prisma.organisation.findFirst({ select: { ballotWeightingEnabled: true, ballotWeightScope: true } })
        if (org?.ballotWeightingEnabled) await resetBallotStreak(candidate.userId, entry.run.ballotId, org.ballotWeightScope)
        await recordAuditLog(prisma, {
          actorId: userId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: candidate.id,
          before: { status: 'WAITLISTED', waitlistPosition: candidate.waitlistPosition },
          after: { status: 'WON', assetId: asset.id, bookingId: result.bookingId },
        })
        promoted = true
        break
      }
    }
  }

  if (!promoted && entry.run.ballot.autoPromoteWaitlist) {
    // Nobody left to promote (or the asset genuinely can't be
    // reassigned) — release it the same way any other cancellation does.
    const nextQueued = await promoteNextQueueEntry(assetId, booking.startsAt, booking.endsAt)
    if (nextQueued) {
      await enqueueNotification({
        type: NotificationType.QUEUE_PROMOTED,
        userId: nextQueued.userId,
        queueEntryId: nextQueued.id,
        claimDeadline: nextQueued.claimDeadline.toISOString(),
      })
      dispatchWebhook('queue.promoted', { id: nextQueued.id, userId: nextQueued.userId, assetId: nextQueued.assetId, claimDeadline: nextQueued.claimDeadline.toISOString() }).catch(() => {})
    }
    if (asset?.floorId) {
      const tz = await resolveBuildingTimezone(prisma, asset.floor?.buildingId ?? null)
      const slotDate = localDateStr(booking.startsAt, tz)
      await fanOutFloorAvailable(assetId, asset.floorId, null, slotDate, entry.userId).catch(() => {})
    }
  }

  return { ok: true }
}

/** Remove a person from a drawn run's waitlist without disturbing bookings. */
export async function revokeWaitlistedEntry(entryId: string, actorId: string): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({ where: { id: entryId } })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Entry not found' }
  const claimed = await prisma.ballotEntry.updateMany({
    where: { id: entryId, status: 'WAITLISTED' }, data: { status: 'REVOKED' },
  })
  if (claimed.count === 0) return { ok: false, status: 409, code: 'ALREADY_RESOLVED', message: 'Entry is no longer waitlisted' }
  await recordAuditLog(prisma, {
    actorId, action: 'ballot_entry.revoked', resourceType: 'BallotEntry', resourceId: entryId,
    before: { status: 'WAITLISTED', waitlistPosition: entry.waitlistPosition }, after: { status: 'REVOKED' },
  })
  return { ok: true }
}

/** Admin-selected promotion into any currently free, eligible asset in this run. */
export async function promoteWaitlistedEntry(entryId: string, actorId: string): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({
    where: { id: entryId }, include: { run: { include: { ballot: true } } },
  })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Entry not found' }
  if (entry.status !== 'WAITLISTED' || entry.run.status !== 'DRAWN') {
    return { ok: false, status: 409, code: 'NOT_WAITLISTED', message: 'Entry is not on a drawn waitlist' }
  }
  if (await prisma.ballotEntry.count({ where: { runId: entry.runId, status: 'ENTERED' } }) > 0) {
    return { ok: false, status: 409, code: 'DRAW_IN_PROGRESS', message: 'Wait until the draw is complete before promoting an entrant' }
  }

  // Manual releases retain their exact slot until an admin promotes someone.
  // Claim the release, booking and waitlist entry in one asset-locked
  // transaction; there is no gap in which ordinary booking can take it.
  const releases = await prisma.ballotRelease.findMany({
    where: { runId: entry.runId, endsAt: { gt: new Date() } },
    orderBy: { createdAt: 'asc' },
  })
  for (const release of releases) {
    const asset = await prisma.asset.findUnique({ where: { id: release.assetId }, select: { id: true, floorId: true, floor: { select: { buildingId: true } } } })
    if (!asset?.floorId || !asset.floor || !(await checkGroupAccess(entry.userId, asset.floor.buildingId, asset.floorId))) continue
    const result = await prisma.$transaction(async (tx) => {
      await lockAssetForBooking(tx, release.assetId)
      const held = await tx.ballotRelease.findUnique({ where: { id: release.id } })
      if (!held) return null
      const conflict = await tx.booking.findFirst({
        where: { assetId: held.assetId, status: { in: ['CONFIRMED', 'PENDING_APPROVAL'] }, startsAt: { lt: held.endsAt }, endsAt: { gt: held.startsAt } },
        select: { id: true },
      })
      if (conflict) return null
      const booking = await tx.booking.create({ data: { userId: entry.userId, assetId: held.assetId, startsAt: held.startsAt, endsAt: held.endsAt, status: 'CONFIRMED' } })
      const claimed = await tx.ballotEntry.updateMany({
        where: { id: entry.id, status: 'WAITLISTED' },
        data: { status: 'WON', assetId: held.assetId, bookingId: booking.id },
      })
      if (claimed.count === 0) throw new BallotClaimLostError()
      await tx.ballotRelease.delete({ where: { id: held.id } })
      return booking
    }).catch((err) => {
      if (err instanceof BallotClaimLostError || isOverlapConstraintViolation(err)) return null
      throw err
    })
    if (!result) continue
    dispatchWebhook('booking.created', { id: result.id, userId: entry.userId, assetId: release.assetId, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
    await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
    await recordAuditLog(prisma, {
      actorId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: entry.id,
      before: { status: 'WAITLISTED', waitlistPosition: entry.waitlistPosition },
      after: { status: 'WON', assetId: release.assetId, bookingId: result.id },
    })
    return { ok: true }
  }

  const assets = await resolveBallotAssetPool(entry.run.ballot)
  for (const asset of assets) {
    if (!(await checkGroupAccess(entry.userId, asset.buildingId, asset.floorId))) continue
    const slot = await resolveSlotInstants(entry.run, entry.run.ballot, asset.buildingId)
    if (slot.endsAt <= new Date()) continue
    const result = await tryAssign(entry.userId, asset, entry.run, entry.run.ballot)
    if (!result) continue
    const claimed = await prisma.ballotEntry.updateMany({
      where: { id: entry.id, status: 'WAITLISTED' },
      data: { status: 'WON', assetId: asset.id, bookingId: result.bookingId },
    })
    if (claimed.count === 0) {
      await prisma.booking.update({ where: { id: result.bookingId }, data: { status: 'CANCELLED' } })
      return { ok: false, status: 409, code: 'ALREADY_RESOLVED', message: 'Entry is no longer waitlisted' }
    }
    dispatchWebhook('booking.created', { id: result.bookingId, userId: entry.userId, assetId: asset.id, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
    await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
    const org = await prisma.organisation.findFirst({ select: { ballotWeightingEnabled: true, ballotWeightScope: true } })
    if (org?.ballotWeightingEnabled) await resetBallotStreak(entry.userId, entry.run.ballotId, org.ballotWeightScope)
    await recordAuditLog(prisma, {
      actorId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: entry.id,
      before: { status: 'WAITLISTED', waitlistPosition: entry.waitlistPosition },
      after: { status: 'WON', assetId: asset.id, bookingId: result.bookingId },
    })
    return { ok: true }
  }
  return { ok: false, status: 409, code: 'NO_AVAILABLE_ASSET', message: 'No eligible asset is available for this entrant' }
}

/**
 * Computes the next scheduled draw date (UTC midnight, calendar-only — see
 * BallotRun.slotStartsAt's convention) for a recurring ballot, strictly
 * after `after`. Interpreted in the org's default timezone (see #72) —
 * a ballot can span multiple buildings with different timezones, so there
 * is no single "the" building to anchor the schedule itself to; only each
 * winner's actual booking instant is building-timezone-specific.
 */
function computeNextRunDate(
  frequency: 'WEEKLY' | 'MONTHLY',
  dayOfWeek: number | null,
  dayOfMonth: number | null,
  after: Date,
): Date {
  const cursor = new Date(Date.UTC(after.getUTCFullYear(), after.getUTCMonth(), after.getUTCDate()))
  cursor.setUTCDate(cursor.getUTCDate() + 1)
  if (frequency === 'WEEKLY') {
    while (cursor.getUTCDay() !== dayOfWeek) cursor.setUTCDate(cursor.getUTCDate() + 1)
    return cursor
  }
  // MONTHLY — dayOfMonth is capped at 28 (see createBallotSchema) so it
  // always exists in every month, no clamping needed.
  if (cursor.getUTCDate() > (dayOfMonth ?? 1)) {
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  cursor.setUTCDate(dayOfMonth ?? 1)
  return cursor
}

/** Builds the slotStartsAt/slotEndsAt (date-only) pair for a run whose draw lands on `drawDate`. */
function computeSlotDates(ballot: { slotLeadDays: number; slotDurationDays: number }, drawDate: Date): { slotStartsAt: Date; slotEndsAt: Date } {
  const slotStartsAt = new Date(drawDate)
  slotStartsAt.setUTCDate(slotStartsAt.getUTCDate() + ballot.slotLeadDays)
  const slotEndsAt = new Date(slotStartsAt)
  slotEndsAt.setUTCDate(slotEndsAt.getUTCDate() + ballot.slotDurationDays - 1)
  return { slotStartsAt, slotEndsAt }
}

/**
 * Creates the immediate single run for a ONCE ballot, or (called from the
 * ballot-open-registration cron) the next run for a recurring one, if it's
 * time to open registration and no run for that cycle exists yet. Returns
 * whether a run was actually created, so callers that need to distinguish
 * "created" from "nothing to do" (the manual admin trigger — see
 * routes/ballots.ts) don't have to re-derive it themselves.
 *
 * `force` (only ever passed true by the manual admin trigger, never by the
 * cron) bypasses the registration-open-time gate for a recurring ballot,
 * opening registration immediately regardless of the configured schedule —
 * without it, the gate meant the admin "open run now" action silently
 * no-op'd whenever it wasn't yet the scheduled time, while still reporting
 * success back to the caller.
 */
export async function ensureNextBallotRun(ballotId: string, options: { force?: boolean; actorId?: string | null } = {}): Promise<boolean> {
  // Lock the parent Ballot row for the whole check-then-create sequence
  // below. Without this, two concurrent calls for the same ballot (the
  // hourly cron racing a manual admin "open run now" trigger, or two
  // overlapping cron ticks) can both pass the "no existing run for this
  // cycle" check and each create their own BallotRun — BallotRun has no
  // unique constraint on ballotId/registrationClosesAt to catch that at the
  // DB level, and BallotEntry is only unique per (runId, userId), so the
  // same user could then enter and win a desk in both duplicate runs.
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Ballot" WHERE id = ${ballotId} FOR UPDATE`
    if (locked.length === 0) return false

    const ballot = await tx.ballot.findUnique({ where: { id: ballotId } })
    if (!ballot || ballot.status !== 'ACTIVE') return false

    const now = new Date()

    if (ballot.frequency === 'ONCE') {
      const existing = await tx.ballotRun.findFirst({ where: { ballotId } })
      if (existing) return false
      // ONCE ballots draw as soon as their registration window elapses from
      // creation — no weekday/day-of-month schedule involved.
      const registrationClosesAt = new Date(now.getTime() + ballot.registrationWindowHours * 60 * 60 * 1000)
      const drawDateOnly = new Date(Date.UTC(registrationClosesAt.getUTCFullYear(), registrationClosesAt.getUTCMonth(), registrationClosesAt.getUTCDate()))
      const { slotStartsAt, slotEndsAt } = computeSlotDates(ballot, drawDateOnly)
      const run = await tx.ballotRun.create({
        data: {
          ballotId,
          registrationOpensAt: now,
          registrationClosesAt,
          slotStartsAt,
          slotEndsAt,
        },
      })
      await recordAuditLog(tx, {
        actorId: options.actorId ?? null,
        action: 'ballot_run.opened',
        resourceType: 'BallotRun',
        resourceId: run.id,
        after: { ballotId, registrationOpensAt: run.registrationOpensAt, registrationClosesAt: run.registrationClosesAt },
      })
      return true
    }

    const nextDrawDate = computeNextRunDate(ballot.frequency, ballot.dayOfWeek, ballot.dayOfMonth, now)
    const registrationOpensAt = new Date(nextDrawDate.getTime() - ballot.registrationWindowHours * 60 * 60 * 1000)
    if (!options.force && registrationOpensAt > now) return false // not yet time to open this cycle's registration

    const alreadyExists = await tx.ballotRun.findFirst({
      where: { ballotId, registrationClosesAt: nextDrawDate, status: { not: 'CANCELLED' } },
    })
    if (alreadyExists) return false

    const { slotStartsAt, slotEndsAt } = computeSlotDates(ballot, nextDrawDate)
    const run = await tx.ballotRun.create({
      data: {
        ballotId,
        // The computed value, not `now` — when registrationWindowHours is
        // longer than the gap between recurrence cycles (e.g. a 10-day
        // window on a weekly ballot), this cron (hourly) may not notice the
        // cycle is due until sometime after the window was actually meant to
        // open. Recording the intended open time here keeps the run's stated
        // window honest even though the hourly cron granularity means
        // entrants might see it announced a bit later than that. When forced
        // open early by an admin, `now` IS the actual open time — there's no
        // "intended" time to honour instead, the admin's action is the intent.
        registrationOpensAt: options.force && registrationOpensAt > now ? now : registrationOpensAt,
        registrationClosesAt: nextDrawDate,
        slotStartsAt,
        slotEndsAt,
      },
    })
    await recordAuditLog(tx, {
      actorId: options.actorId ?? null,
      action: 'ballot_run.opened',
      resourceType: 'BallotRun',
      resourceId: run.id,
      after: { ballotId, registrationOpensAt: run.registrationOpensAt, registrationClosesAt: run.registrationClosesAt, forced: options.force ?? false },
    })
    return true
  })
}

/** Cron: for every ACTIVE ballot, spawn its next run if one isn't already open/pending. */
export async function handleBallotOpenRegistration(): Promise<void> {
  const ballots = await prisma.ballot.findMany({ where: { status: 'ACTIVE' }, select: { id: true } })
  for (const b of ballots) {
    await ensureNextBallotRun(b.id).catch((err) => {
      process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Failed to ensure next run', ballotId: b.id, err: String(err) }) + '\n')
    })
  }
}

/** Cron: draw every run whose registration has closed. */
export async function handleBallotDraw(): Promise<void> {
  const dueRuns = await prisma.ballotRun.findMany({
    where: {
      registrationClosesAt: { lte: new Date() },
      OR: [{ status: 'OPEN' }, { status: 'DRAWN', entries: { some: { status: 'ENTERED' } } }],
    },
    select: { id: true },
  })
  for (const run of dueRuns) {
    await runDrawForRun(run.id).catch((err) => {
      process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Failed to draw run', runId: run.id, err: String(err) }) + '\n')
    })
  }
}

// Re-exported so routes/ballots.ts doesn't need its own pg-boss handle for the manual-trigger endpoints.
export { getBoss }

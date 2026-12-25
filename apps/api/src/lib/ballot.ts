import { prisma } from './prisma.js'
import { NotificationType } from '@roomer/shared'
import { checkZoneGroupOverlap, lockAssetForBooking, lockUserForBookingQuota, hasBlockingOverlap, isOverlapConstraintViolation } from './booking.js'
import { resolveBuildingTimezone, zonedWallClockToUtc, localDateStr } from './timezone.js'
import { checkGroupAccess } from '../routes/groups.js'
import { enqueueNotification, promoteNextQueueEntry, fanOutFloorAvailable, getBoss, drainNotificationOutbox } from './queue.js'
import { dispatchWebhook } from './webhook.js'
import { recordAuditLog } from './audit.js'
import { getManagedBuildingIds, getManagedFloorIds } from '../middleware/requireRole.js'
import { acceptsBuilding, buildingRank, policyForRun, snapshotBallotPolicy } from './ballot-policy.js'
import type { BallotPolicy } from './ballot-policy.js'
import type { Booking, Prisma } from '@prisma/client'
import { maximizeBallotPlacements } from './ballot-matching.js'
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

interface BallotAsset {
  id: string
  floorId: string
  buildingId: string
  zoneGroupId: string | null
}

/**
 * Whether this person could use the asset for the slot: they can get into the
 * building and floor, and hold no overlapping booking in the same zone group.
 */
async function canTakeAsset(userId: string, asset: BallotAsset, slot: { startsAt: Date; endsAt: Date }): Promise<boolean> {
  if (!(await checkGroupAccess(userId, asset.buildingId, asset.floorId))) return false
  return !asset.zoneGroupId || !(await checkZoneGroupOverlap(prisma, userId, asset.id, slot.startsAt, slot.endsAt))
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
}): Promise<BallotAsset[]> {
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
    select: { id: true, floorId: true, floor: { select: { buildingId: true } }, primaryZone: { select: { zoneGroupId: true } } },
  })

  return assets
    .filter((a): a is typeof a & { floorId: string } => !!a.floorId)
    .map((a) => ({ id: a.id, floorId: a.floorId!, buildingId: a.floor!.buildingId, zoneGroupId: a.primaryZone?.zoneGroupId ?? null }))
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
export async function resolveSlotInstants(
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
 * Returns the created booking id, 'ASSET_TAKEN' if the asset turned out to
 * already be taken (a real race against ordinary booking activity), or
 * 'USER_CONFLICT' if this person has since booked in the same zone group and
 * the asset is still free for somebody else.
 */
async function tryAssign(
  userId: string,
  asset: BallotAsset,
  run: { slotStartsAt: Date; slotEndsAt: Date },
  ballot: { slotStartTime: string; slotEndTime: string; winnerResponse: 'IMMEDIATE' | 'OFFER' },
): Promise<{ bookingId: string; startsAt: Date; endsAt: Date } | 'ASSET_TAKEN' | 'USER_CONFLICT'> {
  const { startsAt, endsAt } = await resolveSlotInstants(run, ballot, asset.buildingId)

  try {
    const booking = await prisma.$transaction(async (tx) => {
      await lockAssetForBooking(tx, asset.id)
      if (await hasBlockingOverlap(tx, asset.id, startsAt, endsAt)) return 'ASSET_TAKEN' as const
      await lockUserForBookingQuota(tx, userId)
      if (await checkZoneGroupOverlap(tx, userId, asset.id, startsAt, endsAt)) return 'USER_CONFLICT' as const
      return tx.booking.create({
        data: { userId, assetId: asset.id, startsAt, endsAt, status: ballot.winnerResponse === 'OFFER' ? 'BALLOT_OFFERED' : 'CONFIRMED' },
      })
    })
    if (typeof booking === 'string') return booking
    return { bookingId: booking.id, startsAt, endsAt }
  } catch (err) {
    // Database-level backstop (booking_no_overlap) — same as any other
    // booking-creating path, treat as "this asset just became unavailable".
    if (isOverlapConstraintViolation(err)) return 'ASSET_TAKEN'
    throw err
  }
}

/**
 * Runs the draw for one BallotRun: every ENTERED entry is matched, in
 * random order, against the ballot's asset pool (also access-rechecked —
 * time may have passed since the user entered). Winners get a real
 * CONFIRMED booking + BALLOT_WON notification; everyone left over joins a
 * waitlist in the same weighted draw order and is notified of their position.
 * Interrupted DRAWN runs retain their saved order and resume under a
 * cross-process lock.
 */
export async function runDrawForRun(runId: string, actorId: string | null = null): Promise<void> {
  const lockClient = new Client({ connectionString: env.DATABASE_URL })
  await lockClient.connect()
  let hasLock = false
  try {
  const lock = await lockClient.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1, hashtext($2)) AS locked', [4250, runId])
  hasLock = lock.rows[0]?.locked ?? false
  if (!hasLock) return
  // Someone blocked since entering can't use a place. Resolved here rather than
  // skipped, because a run is redrawn for as long as it has ENTERED entries.
  await prisma.ballotEntry.updateMany({
    where: { runId, status: 'ENTERED', user: { accountStatus: { not: 'ACTIVE' } }, run: { status: { in: ['OPEN', 'DRAWN'] } } },
    data: { status: 'REVOKED' },
  })
  const run = await prisma.ballotRun.findUnique({
    where: { id: runId },
    include: { ballot: true, entries: { where: { status: 'ENTERED' } } },
  })
  if (!run || (run.status !== 'OPEN' && run.status !== 'DRAWN') || (run.status === 'DRAWN' && run.entries.length === 0)) return

  if (run.status === 'OPEN') {
    const claimed = await prisma.ballotRun.updateMany({
      where: { id: runId, status: 'OPEN' },
      data: { status: 'DRAWN', drawnAt: new Date() },
    })
    if (claimed.count === 0) return
  }

  const policy = policyForRun(run)
  const pool = await resolveBallotAssetPool(policy)
  // Mutable — assets are only ever spliced out when genuinely gone (won by
  // someone, or raced away by ordinary booking activity), never just because
  // one entrant lacked access to them. A shared read cursor that only ever
  // advanced would permanently discard an asset the moment any entrant
  // skipped it for lacking access, denying it to every later entrant even
  // though it was never actually assigned to anyone.
  const slotByBuilding = new Map<string, { startsAt: Date; endsAt: Date }>()
  const availableAssets = shuffle((await Promise.all(pool.map(async (asset) => {
    const slot = await resolveSlotInstants(run, policy, asset.buildingId)
    slotByBuilding.set(asset.buildingId, slot)
    if (slot.endsAt <= new Date()) return null
    if (policy.winnerResponse === 'OFFER' && slot.startsAt <= new Date()) return null
    const blocked = await prisma.booking.findFirst({
      where: { assetId: asset.id, status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] }, startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt } },
      select: { id: true },
    })
    const held = await prisma.ballotEntry.findFirst({
      where: { assetId: asset.id, releasePending: true, booking: { startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt } } },
      select: { id: true },
    })
    return blocked || held ? null : asset
  }))).filter((asset) => asset !== null))

  // Weighted-priority draw order (see #270): an entrant who's lost recent
  // ballots gets a better-than-even chance this time, so nobody can lose the
  // same recurring ballot indefinitely with no improving odds. Off by
  // default — weight 1 for everyone reduces weightedShuffle to a plain
  // uniform shuffle, identical to the original unweighted behaviour.
  const weightingEnabled = policy.weightingEnabled
  const weightScope = policy.weightScope

  // Each entrant's current streak, read fresh right before the draw — from
  // the per-ballot table or the org-wide per-user counter depending on
  // Organisation.ballotWeightScope.
  const streakByUserId = new Map<string, number>()
  if (weightingEnabled && run.entries.length > 0) {
    if (weightScope === 'GLOBAL') {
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
    const streak = Math.min(streakByUserId.get(userId) ?? 0, policy.weightCapStreak)
    return 1 + streak * policy.weightIncrement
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

  // Build eligible candidates once. Matching can move a flexible earlier
  // entrant to their second choice when that makes room for a strict entrant.
  const candidates: typeof availableAssets[] = []
  for (const entry of shuffledEntries) {
    const eligible: typeof availableAssets = []
    for (const asset of availableAssets) {
      if (!acceptsBuilding(entry, asset.buildingId)) continue
      if (!(await canTakeAsset(entry.userId, asset, slotByBuilding.get(asset.buildingId)!))) continue
      eligible.push(asset)
    }
    candidates.push(eligible.sort((a, b) => buildingRank(entry, a.buildingId) - buildingRank(entry, b.buildingId)))
  }
  const planned = policy.allocationStrategy === 'MAXIMIZE_PLACEMENTS'
    ? maximizeBallotPlacements(candidates.map((assets) => assets.map((asset) => asset.id)))
    : null

  let wonCount = 0
  let lostCount = 0
  const lastWaitlisted = await prisma.ballotEntry.findFirst({
    where: { runId, waitlistPosition: { not: null } }, orderBy: { waitlistPosition: 'desc' }, select: { waitlistPosition: true },
  })
  let waitlistPosition = lastWaitlisted?.waitlistPosition ?? 0
  for (const [entryIndex, entry] of shuffledEntries.entries()) {
    // Re-check access — the user's group/role access may have changed
    // between entering and the draw closing.
    let assigned: { bookingId: string; startsAt: Date; endsAt: Date } | null = null
    const orderedAssets = planned
      ? candidates[entryIndex].filter((asset) => asset.id === planned.get(entryIndex))
      : candidates[entryIndex]
    for (const candidate of orderedAssets) {
      if (!availableAssets.some((asset) => asset.id === candidate.id)) continue
      const result = await tryAssign(entry.userId, candidate, run, policy)
      if (result === 'USER_CONFLICT') continue
      if (result !== 'ASSET_TAKEN') {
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
          data: {
            status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON',
            assetId: candidate.id, bookingId: result.bookingId,
            offerExpiresAt: policy.winnerResponse === 'OFFER'
              ? new Date(Math.min(Date.now() + policy.offerWindowHours * 3_600_000, result.startsAt.getTime())) : null,
          },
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
        availableAssets.splice(availableAssets.findIndex((asset) => asset.id === candidate.id), 1)
        if (policy.winnerResponse === 'OFFER') {
          await enqueueNotification({ type: NotificationType.BALLOT_OFFERED, userId: entry.userId, ballotEntryId: entry.id })
        } else {
          dispatchWebhook('booking.created', { id: result.bookingId, userId: entry.userId, assetId: candidate.id, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
          await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
        }
        // Only touched when weighting is actually enabled — a losing streak
        // accrued while weighting was off (and therefore never affected any
        // draw) shouldn't need an explicit reset write it never needed in
        // the first place, and if weighting is later re-enabled it should
        // start counting losses from that point on, not from whatever state
        // a stale row happened to be left in.
        if (weightingEnabled) await resetBallotStreak(entry.userId, run.ballotId, weightScope)
        wonCount++
        break
      }
      // Asset was taken by ordinary booking activity during the draw.
      availableAssets.splice(availableAssets.findIndex((asset) => asset.id === candidate.id), 1)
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
        if (weightingEnabled) await incrementBallotStreak(entry.userId, run.ballotId, weightScope)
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
async function assignReleasedPlace(
  sourceEntryId: string,
  candidate: { id: string; userId: string },
  assetId: string,
  policy: BallotPolicy,
): Promise<Booking | null> {
  return prisma.$transaction(async (tx) => {
    await lockAssetForBooking(tx, assetId)
    const source = await tx.ballotEntry.findUnique({ where: { id: sourceEntryId }, include: { booking: true } })
    if (!source?.releasePending || source.assetId !== assetId || !source.booking || source.booking.endsAt <= new Date()) return null
    if (policy.winnerResponse === 'OFFER' && source.booking.startsAt <= new Date()) return null
    const conflict = await tx.booking.findFirst({ where: {
      assetId, status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] },
      startsAt: { lt: source.booking.endsAt }, endsAt: { gt: source.booking.startsAt },
    }, select: { id: true } })
    if (conflict) return null
    await lockUserForBookingQuota(tx, candidate.userId)
    if (await checkZoneGroupOverlap(tx, candidate.userId, assetId, source.booking.startsAt, source.booking.endsAt)) return null
    const booking = await tx.booking.create({ data: {
      userId: candidate.userId, assetId,
      startsAt: source.booking.startsAt, endsAt: source.booking.endsAt,
      status: policy.winnerResponse === 'OFFER' ? 'BALLOT_OFFERED' : 'CONFIRMED',
    } })
    const claimed = await tx.ballotEntry.updateMany({
      where: { id: candidate.id, status: 'WAITLISTED' },
      data: {
        status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON', assetId, bookingId: booking.id,
        offerExpiresAt: policy.winnerResponse === 'OFFER'
          ? new Date(Math.min(Date.now() + policy.offerWindowHours * 3_600_000, booking.startsAt.getTime())) : null,
      },
    })
    const released = await tx.ballotEntry.updateMany({ where: { id: sourceEntryId, releasePending: true }, data: { releasePending: false } })
    if (claimed.count === 0 || released.count === 0) throw new BallotClaimLostError()
    return booking
  }).catch((err) => {
    if (err instanceof BallotClaimLostError || isOverlapConstraintViolation(err)) return null
    throw err
  })
}

async function fillAutomaticRelease(sourceEntryId: string, actorId: string | null): Promise<void> {
  const source = await prisma.ballotEntry.findUnique({
    where: { id: sourceEntryId },
    include: { booking: true, run: { include: { ballot: true } }, asset: { include: { floor: { select: { buildingId: true } } } } },
  })
  if (!source?.releasePending || !source.booking) return
  const policy = policyForRun(source.run)
  if (!policy.autoPromoteWaitlist) return
  const asset = source.asset
  if (!source.run.waitlistClosedAt && asset?.floorId && asset.floor && source.booking.endsAt > new Date() && (policy.winnerResponse !== 'OFFER' || source.booking.startsAt > new Date())) {
    const waitlisted = await prisma.ballotEntry.findMany({
      where: { runId: source.runId, status: 'WAITLISTED', user: { accountStatus: 'ACTIVE' } },
      orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    })
    for (const candidate of waitlisted) {
      if (!acceptsBuilding(candidate, asset.floor.buildingId)) continue
      if (!(await checkGroupAccess(candidate.userId, asset.floor.buildingId, asset.floorId))) continue
      const booked = await assignReleasedPlace(source.id, candidate, asset.id, policy)
      if (!booked) continue
      if (policy.winnerResponse === 'OFFER') {
        await enqueueNotification({ type: NotificationType.BALLOT_OFFERED, userId: candidate.userId, ballotEntryId: candidate.id })
      } else {
        dispatchWebhook('booking.created', { id: booked.id, userId: candidate.userId, assetId: asset.id, startsAt: booked.startsAt, endsAt: booked.endsAt }).catch(() => {})
        await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: candidate.userId, ballotEntryId: candidate.id })
      }
      if (policy.weightingEnabled) await resetBallotStreak(candidate.userId, source.run.ballotId, policy.weightScope)
      await recordAuditLog(prisma, { actorId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: candidate.id,
        before: { status: 'WAITLISTED', waitlistPosition: candidate.waitlistPosition },
        after: { status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON', assetId: asset.id, bookingId: booked.id },
      })
      return
    }
  }
  // There is no eligible ballot entrant for this released place.
  await resolveBallotRelease(source.id, actorId)
}

/** Close a held release and hand the place to the ordinary asset queue. */
export async function resolveBallotRelease(entryId: string, actorId: string | null, reason?: string): Promise<boolean> {
  const source = await prisma.ballotEntry.findUnique({
    where: { id: entryId }, include: { booking: true, asset: { include: { floor: { select: { buildingId: true } } } } },
  })
  if (!source) return false
  const released = await prisma.ballotEntry.updateMany({ where: { id: entryId, releasePending: true }, data: { releasePending: false } })
  if (released.count === 0) return false
  await recordAuditLog(prisma, { actorId, action: 'ballot_entry.release_resolved', resourceType: 'BallotEntry', resourceId: entryId,
    after: { reason: reason ?? 'No eligible ballot entrant remains' },
  })
  if (!source.asset || !source.booking || source.booking.endsAt <= new Date()) return true
  const nextQueued = await promoteNextQueueEntry(source.asset.id, source.booking.startsAt, source.booking.endsAt)
  if (nextQueued) {
    await enqueueNotification({ type: NotificationType.QUEUE_PROMOTED, userId: nextQueued.userId, queueEntryId: nextQueued.id, claimDeadline: nextQueued.claimDeadline.toISOString() })
    dispatchWebhook('queue.promoted', { id: nextQueued.id, userId: nextQueued.userId, assetId: nextQueued.assetId, claimDeadline: nextQueued.claimDeadline.toISOString() }).catch(() => {})
  }
  if (source.asset.floorId) {
    const tz = await resolveBuildingTimezone(prisma, source.asset.floor?.buildingId ?? null)
    const slotDate = localDateStr(source.booking.startsAt, tz)
    await fanOutFloorAvailable(source.asset.id, source.asset.floorId, null, slotDate, source.userId).catch(() => {})
  }
  return true
}

export async function declineBallotEntry(entryId: string, userId: string, admin = false, expireOnly = false): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({
    where: { id: entryId },
    include: { booking: true, run: { include: { ballot: true } } },
  })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Entry not found' }
  if (!admin && entry.userId !== userId) return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Not your entry' }
  if ((entry.status !== 'WON' && entry.status !== 'OFFERED') || !entry.booking || !entry.assetId) {
    return { ok: false, status: 409, code: 'NOT_WON', message: 'This entry has no active assignment to decline' }
  }
  if (expireOnly && (entry.status !== 'OFFERED' || !entry.offerExpiresAt || entry.offerExpiresAt > new Date())) {
    return { ok: false, status: 409, code: 'NOT_EXPIRED', message: 'Offer has not expired' }
  }

  const booking = entry.booking
  const assetId = entry.assetId
  const policy = policyForRun(entry.run)
  const adminIds = await ballotAdminIds(policy)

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
    const bookingClaimed = await tx.booking.updateMany({ where: { id: booking.id, userId: entry.userId, status: entry.status === 'OFFERED' ? 'BALLOT_OFFERED' : 'CONFIRMED' }, data: { status: 'CANCELLED' } })
    const entryClaimed = await tx.ballotEntry.updateMany({
      where: { id: entry.id, status: entry.status, ...(expireOnly ? { offerExpiresAt: { lte: new Date() } } : {}) },
      data: { status: admin ? 'REVOKED' : expireOnly ? 'EXPIRED' : 'DECLINED', offerExpiresAt: null, releasePending: !entry.run.waitlistClosedAt },
    })
    if (bookingClaimed.count === 0 || entryClaimed.count === 0) {
      throw new BallotClaimLostError()
    }
    if (adminIds.length > 0) {
      await tx.notificationOutbox.createMany({ data: adminIds.map((adminId) => ({
        payload: { type: NotificationType.BALLOT_PLACE_RELEASED, userId: adminId, ballotEntryId: entry.id, requiresApproval: !policy.autoPromoteWaitlist },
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
  const liveRun = await prisma.ballotRun.findUnique({ where: { id: entry.runId }, select: { waitlistClosedAt: true } })
  if (liveRun?.waitlistClosedAt) {
    await prisma.ballotEntry.updateMany({ where: { id: entry.id, releasePending: true }, data: { releasePending: false } })
  }
  dispatchWebhook('booking.cancelled', { id: booking.id, userId: entry.userId, assetId }).catch(() => {})
  await recordAuditLog(prisma, {
    actorId: userId,
    action: admin ? 'ballot_entry.revoked' : 'ballot_entry.declined',
    resourceType: 'BallotEntry',
    resourceId: entryId,
    before: { status: entry.status, assetId, bookingId: booking.id },
    after: { status: admin ? 'REVOKED' : expireOnly ? 'EXPIRED' : 'DECLINED' },
  })
  if (admin) {
    await enqueueNotification({ type: NotificationType.BOOKING_CANCELLED_BY_ADMIN, userId: entry.userId, bookingId: booking.id })
  }
  if (expireOnly) {
    await enqueueNotification({ type: NotificationType.BALLOT_OFFER_EXPIRED, userId: entry.userId, ballotEntryId: entry.id })
  }
  await drainNotificationOutbox().catch((err) => {
    process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Admin alerts queued for retry', entryId, err: String(err) }) + '\n')
  })

  if (policy.autoPromoteWaitlist) await fillAutomaticRelease(entry.id, userId)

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
  await enqueueNotification({ type: NotificationType.BALLOT_WAITLIST_REVOKED, userId: entry.userId, ballotEntryId: entryId })
  return { ok: true }
}

/** Admin-selected promotion into any currently free, eligible asset in this run. */
export async function promoteWaitlistedEntry(entryId: string, actorId: string, overrideReason?: string): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({
    where: { id: entryId }, include: { run: { include: { ballot: true } }, user: { select: { accountStatus: true } } },
  })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Entry not found' }
  if (entry.user.accountStatus !== 'ACTIVE') {
    return { ok: false, status: 409, code: 'USER_BLOCKED', message: 'This person\'s account is blocked' }
  }
  if (entry.status !== 'WAITLISTED' || entry.run.status !== 'DRAWN' || entry.run.waitlistClosedAt) {
    return { ok: false, status: 409, code: 'NOT_WAITLISTED', message: 'Entry is not on a drawn waitlist' }
  }
  if (await prisma.ballotEntry.count({ where: { runId: entry.runId, status: 'ENTERED' } }) > 0) {
    return { ok: false, status: 409, code: 'DRAW_IN_PROGRESS', message: 'Wait until the draw is complete before promoting an entrant' }
  }

  const policy = policyForRun(entry.run)
  const earlierEntries = await prisma.ballotEntry.findMany({
    where: { runId: entry.runId, status: 'WAITLISTED', waitlistPosition: { lt: entry.waitlistPosition ?? 0 }, user: { accountStatus: 'ACTIVE' } },
  })
  const earlierCanUse = async (asset: BallotAsset): Promise<boolean> => {
    const slot = await resolveSlotInstants(entry.run, policy, asset.buildingId)
    for (const earlier of earlierEntries) {
      if (acceptsBuilding(earlier, asset.buildingId) && await canTakeAsset(earlier.userId, asset, slot)) return true
    }
    return false
  }
  let orderBlocked = false
  const orderAllows = async (asset: BallotAsset): Promise<boolean> => {
    if (!(await earlierCanUse(asset))) return true
    if (!policy.allowOutOfOrderPromotion || !overrideReason?.trim()) {
      orderBlocked = true
      return false
    }
    return true
  }

  const pool = await resolveBallotAssetPool(policy)
  const pendingReleases = await prisma.ballotEntry.findMany({
    where: { runId: entry.runId, releasePending: true, booking: { endsAt: { gt: new Date() } } },
    include: { booking: true },
    orderBy: { updatedAt: 'asc' },
  })
  for (const release of pendingReleases) {
    const asset = pool.find((candidate) => candidate.id === release.assetId)
    if (!asset || !release.booking || !acceptsBuilding(entry, asset.buildingId)) continue
    if (policy.winnerResponse === 'OFFER' && release.booking.startsAt <= new Date()) continue
    if (!(await checkGroupAccess(entry.userId, asset.buildingId, asset.floorId))) continue
    if (!(await orderAllows(asset))) continue
    const booked = await assignReleasedPlace(release.id, entry, asset.id, policy)
    if (!booked) continue
    if (policy.winnerResponse === 'OFFER') {
      await enqueueNotification({ type: NotificationType.BALLOT_OFFERED, userId: entry.userId, ballotEntryId: entry.id })
    } else {
      dispatchWebhook('booking.created', { id: booked.id, userId: entry.userId, assetId: asset.id, startsAt: booked.startsAt, endsAt: booked.endsAt }).catch(() => {})
      await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
    }
    if (policy.weightingEnabled) await resetBallotStreak(entry.userId, entry.run.ballotId, policy.weightScope)
    await recordAuditLog(prisma, { actorId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: entry.id,
      before: { status: 'WAITLISTED', waitlistPosition: entry.waitlistPosition },
      after: { status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON', assetId: asset.id, bookingId: booked.id, overrideReason: overrideReason?.trim() || null },
    })
    return { ok: true }
  }

  if (!policy.allowExtraAssetPromotion) {
    if (orderBlocked) return { ok: false, status: policy.allowOutOfOrderPromotion ? 400 : 409, code: policy.allowOutOfOrderPromotion ? 'OVERRIDE_REASON_REQUIRED' : 'OUT_OF_ORDER_DISABLED', message: policy.allowOutOfOrderPromotion ? 'Give a reason for promoting ahead of the waitlist' : 'This ballot requires promotion in draw priority order' }
    return { ok: false, status: 409, code: 'NO_RELEASE_AVAILABLE', message: 'No released place is available for this entrant' }
  }

  const pendingAssetIds = pendingReleases.map((released) => released.assetId)
  const assets = pool.filter((asset) => acceptsBuilding(entry, asset.buildingId))
    .sort((a, b) => {
      const aPending = pendingAssetIds.includes(a.id) ? 0 : 1
      const bPending = pendingAssetIds.includes(b.id) ? 0 : 1
      return aPending - bPending || buildingRank(entry, a.buildingId) - buildingRank(entry, b.buildingId)
    })
  for (const asset of assets) {
    if (!(await checkGroupAccess(entry.userId, asset.buildingId, asset.floorId))) continue
    const slot = await resolveSlotInstants(entry.run, entry.run.ballot, asset.buildingId)
    if (slot.endsAt <= new Date() || (policy.winnerResponse === 'OFFER' && slot.startsAt <= new Date())) continue
    if (!(await orderAllows(asset))) continue
    const result = await tryAssign(entry.userId, asset, entry.run, policy)
    if (typeof result === 'string') continue
    const claimed = await prisma.ballotEntry.updateMany({
      where: { id: entry.id, status: 'WAITLISTED' },
      data: {
        status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON', assetId: asset.id, bookingId: result.bookingId,
        offerExpiresAt: policy.winnerResponse === 'OFFER'
          ? new Date(Math.min(Date.now() + policy.offerWindowHours * 3_600_000, result.startsAt.getTime())) : null,
      },
    })
    if (claimed.count === 0) {
      await prisma.booking.update({ where: { id: result.bookingId }, data: { status: 'CANCELLED' } })
      return { ok: false, status: 409, code: 'ALREADY_RESOLVED', message: 'Entry is no longer waitlisted' }
    }
    await prisma.ballotEntry.updateMany({ where: { runId: entry.runId, assetId: asset.id, releasePending: true }, data: { releasePending: false } })
    if (policy.winnerResponse === 'OFFER') {
      await enqueueNotification({ type: NotificationType.BALLOT_OFFERED, userId: entry.userId, ballotEntryId: entry.id })
    } else {
      dispatchWebhook('booking.created', { id: result.bookingId, userId: entry.userId, assetId: asset.id, startsAt: result.startsAt, endsAt: result.endsAt }).catch(() => {})
      await enqueueNotification({ type: NotificationType.BALLOT_WON, userId: entry.userId, ballotEntryId: entry.id })
    }
    if (policy.weightingEnabled) await resetBallotStreak(entry.userId, entry.run.ballotId, policy.weightScope)
    await recordAuditLog(prisma, {
      actorId, action: 'ballot_entry.promoted', resourceType: 'BallotEntry', resourceId: entry.id,
      before: { status: 'WAITLISTED', waitlistPosition: entry.waitlistPosition },
      after: { status: policy.winnerResponse === 'OFFER' ? 'OFFERED' : 'WON', assetId: asset.id, bookingId: result.bookingId, overrideReason: overrideReason?.trim() || null },
    })
    return { ok: true }
  }
  if (orderBlocked) return { ok: false, status: policy.allowOutOfOrderPromotion ? 400 : 409, code: policy.allowOutOfOrderPromotion ? 'OVERRIDE_REASON_REQUIRED' : 'OUT_OF_ORDER_DISABLED', message: policy.allowOutOfOrderPromotion ? 'Give a reason for promoting ahead of the waitlist' : 'This ballot requires promotion in draw priority order' }
  return { ok: false, status: 409, code: 'NO_AVAILABLE_ASSET', message: 'No eligible asset is available for this entrant' }
}

export async function acceptBallotOffer(entryId: string, userId: string): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const entry = await prisma.ballotEntry.findUnique({ where: { id: entryId }, include: { booking: true } })
  if (!entry) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Offer not found' }
  if (entry.userId !== userId) return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Not your offer' }
  if (entry.status !== 'OFFERED' || !entry.offerExpiresAt || !entry.booking || !entry.assetId) {
    return { ok: false, status: 409, code: 'NOT_OFFERED', message: 'This offer is no longer available' }
  }
  const now = new Date()
  if (entry.offerExpiresAt <= now || entry.booking.startsAt <= now) {
    return { ok: false, status: 409, code: 'OFFER_EXPIRED', message: 'This offer has expired' }
  }
  const claimed = await prisma.$transaction(async (tx) => {
    const bookingClaimed = await tx.booking.updateMany({ where: { id: entry.booking!.id, status: 'BALLOT_OFFERED' }, data: { status: 'CONFIRMED' } })
    const entryClaimed = await tx.ballotEntry.updateMany({
      where: { id: entryId, status: 'OFFERED', offerExpiresAt: { gt: now } },
      data: { status: 'WON', offerExpiresAt: null },
    })
    if (bookingClaimed.count === 0 || entryClaimed.count === 0) throw new BallotClaimLostError()
    return true
  }).catch((err) => {
    if (err instanceof BallotClaimLostError) return false
    throw err
  })
  if (!claimed) return { ok: false, status: 409, code: 'ALREADY_RESOLVED', message: 'Offer already resolved' }
  dispatchWebhook('booking.created', { id: entry.booking.id, userId, assetId: entry.assetId, startsAt: entry.booking.startsAt, endsAt: entry.booking.endsAt }).catch(() => {})
  await enqueueNotification({ type: NotificationType.BALLOT_WON, userId, ballotEntryId: entryId })
  await recordAuditLog(prisma, {
    actorId: userId, action: 'ballot_entry.offer_accepted', resourceType: 'BallotEntry', resourceId: entryId,
    before: { status: 'OFFERED' }, after: { status: 'WON', bookingId: entry.booking.id },
  })
  return { ok: true }
}

export async function withdrawFromBallotWaitlist(entryId: string, userId: string): Promise<
  | { ok: true }
  | { ok: false; status: number; code: string; message: string }
> {
  const claimed = await prisma.ballotEntry.updateMany({
    where: { id: entryId, userId, status: 'WAITLISTED' }, data: { status: 'WITHDRAWN' },
  })
  if (claimed.count === 0) return { ok: false, status: 409, code: 'NOT_WAITLISTED', message: 'This entry is no longer waitlisted' }
  await recordAuditLog(prisma, {
    actorId: userId, action: 'ballot_entry.waitlist_withdrawn', resourceType: 'BallotEntry', resourceId: entryId,
    before: { status: 'WAITLISTED' }, after: { status: 'WITHDRAWN' },
  })
  return { ok: true }
}

/** Expire outstanding offers and end waitlists once no building can take a new booking. */
export async function handleBallotLifecycle(): Promise<void> {
  const expiredOffers = await prisma.ballotEntry.findMany({
    where: { status: 'OFFERED', offerExpiresAt: { lte: new Date() } }, select: { id: true, userId: true },
  })
  for (const offer of expiredOffers) {
    await declineBallotEntry(offer.id, offer.userId, false, true).catch((err) => {
      process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Failed to expire offer', entryId: offer.id, err: String(err) }) + '\n')
    })
  }
  const pendingAutoReleases = await prisma.ballotEntry.findMany({
    where: { releasePending: true, run: { status: 'DRAWN' } },
    include: { run: { include: { ballot: true } } },
  })
  for (const release of pendingAutoReleases) {
    if (!policyForRun(release.run).autoPromoteWaitlist) continue
    await fillAutomaticRelease(release.id, null).catch((err) => {
      process.stderr.write(JSON.stringify({ level: 'error', msg: '[ballot] Failed to retry automatic promotion', entryId: release.id, err: String(err) }) + '\n')
    })
  }
  const runs = await prisma.ballotRun.findMany({
    where: { status: 'DRAWN', waitlistClosedAt: null },
    include: { ballot: true },
  })
  for (const run of runs) {
    const policy = policyForRun(run)
    const pool = await resolveBallotAssetPool(policy)
    if (await prisma.ballotEntry.count({ where: { runId: run.id, status: 'OFFERED' } }) > 0) continue
    const buildings = [...new Set(pool.map((asset) => asset.buildingId))]
    const starts = await Promise.all(buildings.map(async (buildingId) => [buildingId, (await resolveSlotInstants(run, policy, buildingId)).startsAt.getTime()] as const))
    const startsByBuilding = new Map(starts)
    const closeOffset = policy.waitlistCloseHoursBeforeStart * 3_600_000
    const entries = await prisma.ballotEntry.findMany({ where: { runId: run.id, status: 'WAITLISTED' }, select: { id: true, userId: true, preferredBuildingIds: true, allowOtherBuildings: true } })
    for (const entry of entries) {
      const acceptedStarts = buildings.filter((buildingId) => acceptsBuilding(entry, buildingId)).map((buildingId) => startsByBuilding.get(buildingId)!)
      if (acceptedStarts.length > 0 && Date.now() < Math.max(...acceptedStarts) - closeOffset) continue
      const changed = await prisma.ballotEntry.updateMany({ where: { id: entry.id, status: 'WAITLISTED' }, data: { status: 'LOST' } })
      if (changed.count) await enqueueNotification({ type: NotificationType.BALLOT_WAITLIST_CLOSED, userId: entry.userId, ballotEntryId: entry.id })
    }
    if (await prisma.ballotEntry.count({ where: { runId: run.id, status: 'WAITLISTED' } }) > 0) continue
    const claimed = await prisma.ballotRun.updateMany({ where: { id: run.id, waitlistClosedAt: null }, data: { waitlistClosedAt: new Date() } })
    if (claimed.count === 0) continue
    await prisma.ballotEntry.updateMany({ where: { runId: run.id, releasePending: true }, data: { releasePending: false } })
    await recordAuditLog(prisma, { actorId: null, action: 'ballot_run.waitlist_closed', resourceType: 'BallotRun', resourceId: run.id, after: { status: 'DRAWN', waitlistClosedAt: new Date() } })
  }
}

/**
 * The timezone a ballot's schedule runs in: that of its buildings when they all
 * share one, otherwise the organisation's default.
 */
async function resolveBallotTimezone(tx: Prisma.TransactionClient, ballot: { buildingIds: string[]; floorIds: string[]; scopeAllBuildings: boolean }): Promise<string> {
  const [buildings, orgTimezone] = await Promise.all([
    tx.building.findMany({
      where: ballot.scopeAllBuildings ? {} : { OR: [{ id: { in: ballot.buildingIds } }, { floors: { some: { id: { in: ballot.floorIds } } } }] },
      select: { timezone: true },
    }),
    resolveBuildingTimezone(tx, null),
  ])
  const zones = new Set(buildings.map((building) => building.timezone ?? orgTimezone))
  return zones.size === 1 ? [...zones][0] : orgTimezone
}

/** The calendar date `instant` falls on in `timeZone`, in the date-only (UTC midnight) form of BallotRun.slotStartsAt. */
function calendarDate(instant: Date, timeZone: string): Date {
  return new Date(`${localDateStr(instant, timeZone)}T00:00:00.000Z`)
}

/**
 * Computes the next scheduled draw date for a recurring ballot, strictly after
 * the date `today`. Both are date-only values, not instants: the draw itself
 * happens at the start of that day in the ballot's timezone.
 */
export function computeNextRunDate(
  frequency: 'WEEKLY' | 'MONTHLY',
  dayOfWeek: number | null,
  dayOfMonth: number | null,
  today: Date,
): Date {
  const cursor = new Date(today)
  cursor.setUTCDate(cursor.getUTCDate() + 1)
  if (frequency === 'WEEKLY') {
    while (cursor.getUTCDay() !== dayOfWeek) cursor.setUTCDate(cursor.getUTCDate() + 1)
    return cursor
  }
  // MONTHLY — dayOfMonth is capped at 28 (see createBallotSchema) so it
  // always exists in every month, no clamping needed.
  if (cursor.getUTCDate() > (dayOfMonth ?? 1)) {
    // Day 1 first: moving 31 January on by a month would land in March.
    cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1)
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
    const orgWeighting = ballot.weightingSource === 'ORGANISATION'
      ? await tx.organisation.findFirst({ select: { ballotWeightingEnabled: true, ballotWeightIncrement: true, ballotWeightCapStreak: true, ballotWeightScope: true } })
      : null
    const rules = snapshotBallotPolicy(ballot, orgWeighting)

    const now = new Date()
    const timeZone = await resolveBallotTimezone(tx, ballot)

    if (ballot.frequency === 'ONCE') {
      const existing = await tx.ballotRun.findFirst({ where: { ballotId } })
      if (existing) return false
      // ONCE ballots draw as soon as their registration window elapses from
      // creation — no weekday/day-of-month schedule involved.
      const registrationClosesAt = new Date(now.getTime() + ballot.registrationWindowHours * 60 * 60 * 1000)
      const { slotStartsAt, slotEndsAt } = computeSlotDates(ballot, calendarDate(registrationClosesAt, timeZone))
      const run = await tx.ballotRun.create({
        data: {
          ballotId,
          registrationOpensAt: now,
          registrationClosesAt,
          slotStartsAt,
          slotEndsAt,
          rules,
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

    const nextDrawDate = computeNextRunDate(ballot.frequency, ballot.dayOfWeek, ballot.dayOfMonth, calendarDate(now, timeZone))
    const { year, month, day } = dateParts(nextDrawDate)
    const registrationClosesAt = zonedWallClockToUtc(year, month, day, 0, 0, timeZone)
    const registrationOpensAt = new Date(registrationClosesAt.getTime() - ballot.registrationWindowHours * 60 * 60 * 1000)
    if (!options.force && registrationOpensAt > now) return false // not yet time to open this cycle's registration

    const alreadyExists = await tx.ballotRun.findFirst({
      // A cancelled run still occupies this cycle. Otherwise the hourly
      // scheduler would silently reopen it after the admin cancelled it.
      // Matched on the draw date in any timezone, so that changing the
      // timezone does not open a second run for the same cycle.
      where: { ballotId, registrationClosesAt: {
        gte: new Date(nextDrawDate.getTime() - 14 * 60 * 60 * 1000), lte: new Date(nextDrawDate.getTime() + 14 * 60 * 60 * 1000),
      } },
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
        registrationClosesAt,
        slotStartsAt,
        slotEndsAt,
        rules,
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

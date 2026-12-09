import type { FastifyInstance } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { createBallotSchema, updateBallotSchema, enterBallotSchema, GlobalRole, NotificationType } from '@roomer/shared'
import { requireAuth } from '../middleware/requireAuth.js'
import { getManagedBuildingIds, getManagedFloorIds } from '../middleware/requireRole.js'
import { checkGroupAccess } from './groups.js'
import { ensureNextBallotRun, runDrawForRun, declineBallotEntry, revokeWaitlistedEntry, promoteWaitlistedEntry, resolveBallotAssetPool, resolveSlotInstants, acceptBallotOffer, withdrawFromBallotWaitlist, resolveBallotRelease } from '../lib/ballot.js'
import { recordAuditLog } from '../lib/audit.js'
import { resolveBuildingTimezone } from '../lib/timezone.js'
import { policyForRun } from '../lib/ballot-policy.js'
import { z } from 'zod'
import { enqueueNotification } from '../lib/queue.js'

/**
 * True when the caller may create/manage a ballot over this scope: SUPER_ADMIN,
 * or a building/floor manager for every building/floor listed (not just some
 * of them — managing one of five buildings a ballot spans doesn't entitle you
 * to run a draw across the other four).
 *
 * scopeAllBuildings is SUPER_ADMIN only — a building/floor manager's scope is
 * inherently bounded to what they manage, so org-wide reach isn't theirs to
 * claim. This must be checked explicitly and short-circuit before the
 * buildingIds/floorIds check below: when scopeAllBuildings is set,
 * buildingIds/floorIds are typically empty (per the create/update schema,
 * which allows an empty explicit scope only when scopeAllBuildings is true),
 * and `[].every(...)` is vacuously true — without this guard, ANY
 * non-super-admin caller would trivially pass the scope check for an
 * org-wide ballot.
 */
async function canManageBallotScope(userId: string, isSuperAdmin: boolean, buildingIds: string[], floorIds: string[], scopeAllBuildings: boolean): Promise<boolean> {
  if (isSuperAdmin) return true
  if (scopeAllBuildings) return false
  // An empty scope is nobody's to manage. Both .every() calls below are
  // vacuously true on empty arrays, so without this an empty-scope ballot
  // passed this check for EVERY authenticated user — letting anyone read its
  // entrant list (names + emails), rename it, trigger runs, or delete it.
  // createBallotSchema's refine keeps an empty scope out at creation time, but
  // updateBallotSchema has no equivalent cross-field rule, so PATCH could
  // still put an existing ballot into that state (also guarded below).
  if (buildingIds.length === 0 && floorIds.length === 0) return false
  const [managedBuildingIds, managedFloorIds] = await Promise.all([getManagedBuildingIds(userId), getManagedFloorIds(userId)])
  const buildingSet = new Set(managedBuildingIds)
  const floorSet = new Set(managedFloorIds)
  return buildingIds.every((id) => buildingSet.has(id)) && floorIds.every((id) => floorSet.has(id))
}

/**
 * True when the user has access to at least one building/floor in the
 * ballot's scope — eligibility for entering/seeing a ballot is "you can
 * reach at least one of the assets it might draw from", not "you can
 * reach all of them" (unlike canManageBallotScope, which is about who may
 * *run* it).
 */
async function hasBallotScopeAccess(userId: string, ballot: { buildingIds: string[]; floorIds: string[]; scopeAllBuildings: boolean }): Promise<boolean> {
  if (ballot.scopeAllBuildings) {
    const floors = await prisma.floor.findMany({ select: { id: true, buildingId: true } })
    for (const f of floors) {
      if (await checkGroupAccess(userId, f.buildingId, f.id)) return true
    }
    return false
  }
  for (const buildingId of ballot.buildingIds) {
    const floors = await prisma.floor.findMany({ where: { buildingId }, select: { id: true } })
    for (const f of floors) {
      if (await checkGroupAccess(userId, buildingId, f.id)) return true
    }
  }
  for (const floorId of ballot.floorIds) {
    const floor = await prisma.floor.findUnique({ where: { id: floorId }, select: { buildingId: true } })
    if (floor && await checkGroupAccess(userId, floor.buildingId, floorId)) return true
  }
  return false
}

const ballotSelect = {
  id: true, name: true, createdByUserId: true, buildingIds: true, floorIds: true, scopeAllBuildings: true, assetCategoryIds: true,
  frequency: true, dayOfWeek: true, dayOfMonth: true, registrationWindowHours: true,
  slotStartTime: true, slotEndTime: true, slotLeadDays: true, slotDurationDays: true,
  autoPromoteWaitlist: true,
  allowOutOfOrderPromotion: true, allowExtraAssetPromotion: true,
  preferenceMode: true, allowUnlistedFallback: true, allocationStrategy: true,
  winnerResponse: true, offerWindowHours: true, waitlistCloseHoursBeforeStart: true,
  weightingEnabled: true, weightingSource: true, weightIncrement: true, weightCapStreak: true, weightScope: true,
  status: true, createdAt: true, updatedAt: true,
  _count: { select: { runs: true } },
} as const

export async function ballotRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('onRoute', (route) => { route.schema = { tags: ['Ballots'], ...route.schema } })

  // ─── Admin: template CRUD ──────────────────────────────────────────────────

  // POST /ballots — create a ballot template (SUPER_ADMIN or building/floor manager of the whole scope)
  fastify.post('/', { preHandler: [requireAuth] }, async (request, reply) => {
    const result = createBallotSchema.safeParse(request.body)
    if (!result.success) {
      return reply.status(400).send({ error: { message: 'Validation failed', code: 'VALIDATION_ERROR', details: result.error.flatten() } })
    }
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, result.data.buildingIds, result.data.floorIds, result.data.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions for this scope', code: 'FORBIDDEN' } })
    }

    const ballot = await prisma.ballot.create({
      data: { ...result.data, createdByUserId: request.user.id },
      select: ballotSelect,
    })
    await recordAuditLog(prisma, {
      actorId: request.user.id,
      action: 'ballot.created',
      resourceType: 'Ballot',
      resourceId: ballot.id,
      after: { name: ballot.name, buildingIds: ballot.buildingIds, floorIds: ballot.floorIds, frequency: ballot.frequency },
      ipAddress: request.ip,
    }, request.log)
    // A ONCE ballot's single run opens immediately; a recurring one waits
    // for its first scheduled cycle via the ballot-open-registration cron.
    if (ballot.frequency === 'ONCE') {
      await ensureNextBallotRun(ballot.id, { actorId: request.user.id })
    }
    return reply.status(201).send({ data: ballot })
  })

  // GET /ballots — include every ballot whose full scope the caller manages.
  fastify.get('/', { preHandler: [requireAuth] }, async (request, reply) => {
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    const candidates = await prisma.ballot.findMany({
      select: ballotSelect,
      orderBy: { createdAt: 'desc' },
    })
    const [managedBuildings, managedFloors] = isSuperAdmin
      ? [new Set<string>(), new Set<string>()]
      : await Promise.all([getManagedBuildingIds(request.user.id), getManagedFloorIds(request.user.id)]).then(([buildings, floors]) => [new Set(buildings), new Set(floors)])
    const ballots = isSuperAdmin ? candidates : candidates.filter((ballot) =>
      !ballot.scopeAllBuildings && (ballot.buildingIds.length > 0 || ballot.floorIds.length > 0)
      && ballot.buildingIds.every((id) => managedBuildings.has(id))
      && ballot.floorIds.every((id) => managedFloors.has(id)),
    )
    const withPending = await Promise.all(ballots.map(async (ballot) => ({
      ...ballot,
      pendingReleaseCount: await prisma.ballotEntry.count({ where: { run: { ballotId: ballot.id }, releasePending: true } }),
    })))
    return reply.status(200).send({ data: withPending })
  })

  // GET /ballots/:id — detail
  fastify.get('/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const ballot = await prisma.ballot.findUnique({ where: { id }, select: ballotSelect })
    if (!ballot) return reply.status(404).send({ error: { message: 'Ballot not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, ballot.buildingIds, ballot.floorIds, ballot.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    return reply.status(200).send({ data: ballot })
  })

  // PATCH /ballots/:id — update scope/schedule/status
  fastify.patch('/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const result = updateBallotSchema.safeParse(request.body)
    if (!result.success) {
      return reply.status(400).send({ error: { message: 'Validation failed', code: 'VALIDATION_ERROR', details: result.error.flatten() } })
    }
    const existing = await prisma.ballot.findUnique({ where: { id } })
    if (!existing) return reply.status(404).send({ error: { message: 'Ballot not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, existing.buildingIds, existing.floorIds, existing.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    // If the scope is being widened, the caller must also manage the NEW scope.
    const newBuildingIds = result.data.buildingIds ?? existing.buildingIds
    const newFloorIds = result.data.floorIds ?? existing.floorIds
    const newScopeAllBuildings = result.data.scopeAllBuildings ?? existing.scopeAllBuildings
    const slotDurationDays = result.data.slotDurationDays ?? existing.slotDurationDays
    const slotStartTime = result.data.slotStartTime ?? existing.slotStartTime
    const slotEndTime = result.data.slotEndTime ?? existing.slotEndTime
    if (slotDurationDays === 1 && slotStartTime >= slotEndTime) {
      return reply.status(400).send({ error: { message: 'slotStartTime must be before slotEndTime for a one-day ballot', code: 'VALIDATION_ERROR' } })
    }
    // createBallotSchema refines "at least one building or floor, unless
    // scopeAllBuildings"; updateBallotSchema can't express that on its own
    // because PATCH is partial (the rule is only decidable against the merged
    // result), so it's enforced here. Without it a ballot could be updated
    // into an empty scope, which resolveBallotAssetPool resolves to an empty
    // asset pool — the ballot stays ACTIVE and keeps opening runs that draw
    // nothing, with nothing in the UI explaining why. Checked for super admins
    // too, and before the permission check below, so the caller gets this
    // reason rather than a misleading "insufficient permissions".
    if (!newScopeAllBuildings && newBuildingIds.length === 0 && newFloorIds.length === 0) {
      return reply.status(400).send({
        error: { message: 'Select at least one building or floor, or scope this ballot to all buildings', code: 'VALIDATION_ERROR' },
      })
    }
    const newFrequency = result.data.frequency ?? existing.frequency
    const newDayOfWeek = result.data.dayOfWeek === undefined ? existing.dayOfWeek : result.data.dayOfWeek
    const newDayOfMonth = result.data.dayOfMonth === undefined ? existing.dayOfMonth : result.data.dayOfMonth
    if ((newFrequency === 'WEEKLY' && newDayOfWeek === null) || (newFrequency === 'MONTHLY' && newDayOfMonth === null)) {
      return reply.status(400).send({ error: { message: 'The draw day is required for this frequency', code: 'VALIDATION_ERROR' } })
    }
    const newDuration = result.data.slotDurationDays ?? existing.slotDurationDays
    const newStart = result.data.slotStartTime ?? existing.slotStartTime
    const newEnd = result.data.slotEndTime ?? existing.slotEndTime
    if (newDuration === 1 && newEnd <= newStart) return reply.status(400).send({ error: { message: 'End time must be after start time for a one-day slot', code: 'VALIDATION_ERROR' } })
    if (result.data.frequency && result.data.frequency !== existing.frequency && await prisma.ballotRun.count({ where: { ballotId: id } }) > 0) {
      return reply.status(409).send({ error: { message: 'Frequency cannot change after a run has opened', code: 'FREQUENCY_LOCKED' } })
    }
    if (result.data.status === 'CANCELLED' && await prisma.ballotRun.count({ where: { ballotId: id, status: 'OPEN' } }) > 0) {
      return reply.status(409).send({ error: { message: 'Cancel open runs before archiving this ballot', code: 'OPEN_RUNS_EXIST' } })
    }
    const scheduleFields = ['dayOfWeek', 'dayOfMonth', 'registrationWindowHours', 'slotStartTime', 'slotEndTime', 'slotLeadDays', 'slotDurationDays'] as const
    if (scheduleFields.some((field) => result.data[field] !== undefined && result.data[field] !== existing[field]) && await prisma.ballotRun.count({ where: { ballotId: id, status: 'OPEN' } }) > 0) {
      return reply.status(409).send({ error: { message: 'Cancel or draw the open run before changing its schedule', code: 'OPEN_RUN_SCHEDULE_LOCKED' } })
    }
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, newBuildingIds, newFloorIds, newScopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions for the new scope', code: 'FORBIDDEN' } })
    }

    const updated = await prisma.ballot.update({ where: { id }, data: result.data, select: ballotSelect })
    await recordAuditLog(prisma, {
      actorId: request.user.id,
      action: 'ballot.updated',
      resourceType: 'Ballot',
      resourceId: id,
      before: { name: existing.name, buildingIds: existing.buildingIds, floorIds: existing.floorIds, status: existing.status, autoPromoteWaitlist: existing.autoPromoteWaitlist },
      after: { name: updated.name, buildingIds: updated.buildingIds, floorIds: updated.floorIds, status: updated.status, autoPromoteWaitlist: updated.autoPromoteWaitlist },
      ipAddress: request.ip,
    }, request.log)
    return reply.status(200).send({ data: updated })
  })

  // DELETE /ballots/:id — cascades runs/entries. Does NOT cancel already-won bookings (they behave like any other booking from here on).
  fastify.delete('/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const existing = await prisma.ballot.findUnique({ where: { id } })
    if (!existing) return reply.status(404).send({ error: { message: 'Ballot not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, existing.buildingIds, existing.floorIds, existing.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    await prisma.ballot.delete({ where: { id } })
    await recordAuditLog(prisma, {
      actorId: request.user.id,
      action: 'ballot.deleted',
      resourceType: 'Ballot',
      resourceId: id,
      before: { name: existing.name, buildingIds: existing.buildingIds, floorIds: existing.floorIds },
      ipAddress: request.ip,
    }, request.log)
    return reply.status(200).send({ data: { ok: true } })
  })

  // GET /ballots/:id/runs — list runs for a ballot
  fastify.get('/:id/runs', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const ballot = await prisma.ballot.findUnique({ where: { id } })
    if (!ballot) return reply.status(404).send({ error: { message: 'Ballot not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, ballot.buildingIds, ballot.floorIds, ballot.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const runs = await prisma.ballotRun.findMany({
      where: { ballotId: id },
      include: { _count: { select: { entries: true } } },
      orderBy: { registrationClosesAt: 'desc' },
    })
    const visibleRuns = isSuperAdmin ? runs : (await Promise.all(runs.map(async (run) => {
      const policy = policyForRun({ ...run, ballot })
      return await canManageBallotScope(request.user.id, false, policy.buildingIds, policy.floorIds, policy.scopeAllBuildings) ? run : null
    }))).filter((run) => run !== null)
    const withPending = await Promise.all(visibleRuns.map(async (run) => ({
      ...run,
      pendingReleaseCount: await prisma.ballotEntry.count({ where: { runId: run.id, releasePending: true } }),
    })))
    return reply.status(200).send({ data: withPending })
  })

  // POST /ballots/:id/runs/trigger — force-open the next run now, ahead of its normal schedule
  fastify.post('/:id/runs/trigger', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const ballot = await prisma.ballot.findUnique({ where: { id } })
    if (!ballot) return reply.status(404).send({ error: { message: 'Ballot not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, ballot.buildingIds, ballot.floorIds, ballot.scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    if (ballot.status !== 'ACTIVE') {
      return reply.status(409).send({ error: { message: 'Ballot is not active', code: 'BALLOT_NOT_ACTIVE' } })
    }
    const created = await ensureNextBallotRun(id, { force: true, actorId: request.user.id })
    if (!created) {
      // `force: true` bypasses the schedule gate, so this can only mean a
      // run already exists — either a ONCE ballot's one-and-only run, or a
      // recurring ballot's current cycle (already opened by an earlier
      // trigger or by the cron beating this request to it).
      return reply.status(409).send({ error: { message: 'A run for this ballot is already open', code: 'RUN_ALREADY_EXISTS' } })
    }
    return reply.status(200).send({ data: { ok: true } })
  })

  // GET /ballots/runs/:runId — admin results view (entries + who got what)
  fastify.get('/runs/:runId', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const run = await prisma.ballotRun.findUnique({
      where: { id: runId },
      include: {
        ballot: true,
        entries: {
          include: {
            user: { select: { id: true, displayName: true, email: true } },
            asset: { select: { id: true, name: true } },
          },
          orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    })
    if (!run) return reply.status(404).send({ error: { message: 'Run not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(run).buildingIds, policyForRun(run).floorIds, policyForRun(run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const poolSize = (await resolveBallotAssetPool(policyForRun(run))).length
    let waitlistPosition = 0
    const entries = run.entries.map((entry) => ({
      ...entry,
      currentWaitlistPosition: entry.status === 'WAITLISTED' ? ++waitlistPosition : null,
    }))
    return reply.status(200).send({ data: { ...run, entries, poolSize } })
  })

  // POST /ballots/runs/:runId/draw — force the draw now, ahead of registrationClosesAt
  fastify.post('/runs/:runId/draw', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const run = await prisma.ballotRun.findUnique({ where: { id: runId }, include: { ballot: true } })
    if (!run) return reply.status(404).send({ error: { message: 'Run not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(run).buildingIds, policyForRun(run).floorIds, policyForRun(run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    if (run.status !== 'OPEN') {
      return reply.status(409).send({ error: { message: 'This run has already been drawn or cancelled', code: 'RUN_NOT_OPEN' } })
    }
    await runDrawForRun(runId, request.user.id)
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.post('/runs/:runId/cancel', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const run = await prisma.ballotRun.findUnique({ where: { id: runId }, include: { ballot: true } })
    if (!run) return reply.status(404).send({ error: { message: 'Run not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(run).buildingIds, policyForRun(run).floorIds, policyForRun(run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const cancelled = await prisma.$transaction(async (tx) => {
      const claimed = await tx.ballotRun.updateMany({ where: { id: runId, status: 'OPEN' }, data: { status: 'CANCELLED' } })
      if (claimed.count === 0) return null
      const entries = await tx.ballotEntry.findMany({ where: { runId, status: 'ENTERED' }, select: { id: true, userId: true } })
      await tx.ballotEntry.updateMany({ where: { runId, status: 'ENTERED' }, data: { status: 'CANCELLED' } })
      return entries
    })
    if (!cancelled) return reply.status(409).send({ error: { message: 'Only an open run can be cancelled', code: 'RUN_NOT_OPEN' } })
    await recordAuditLog(prisma, { actorId: request.user.id, action: 'ballot_run.cancelled', resourceType: 'BallotRun', resourceId: runId, before: { status: 'OPEN' }, after: { status: 'CANCELLED', entries: cancelled.length }, ipAddress: request.ip }, request.log)
    for (const entry of cancelled) await enqueueNotification({ type: NotificationType.BALLOT_RUN_CANCELLED, userId: entry.userId, ballotEntryId: entry.id })
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.get('/runs/:runId/preview', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const run = await prisma.ballotRun.findUnique({ where: { id: runId }, include: { ballot: true, entries: { select: { id: true } } } })
    if (!run) return reply.status(404).send({ error: { message: 'Run not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(run).buildingIds, policyForRun(run).floorIds, policyForRun(run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const policy = policyForRun(run)
    const pool = await resolveBallotAssetPool(policy)
    const availability = await Promise.all(pool.map(async (asset) => {
      const slot = await resolveSlotInstants(run, policy, asset.buildingId)
      const conflict = await prisma.booking.findFirst({ where: {
        assetId: asset.id, status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'] },
        startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt },
      }, select: { id: true } })
      const held = await prisma.ballotEntry.findFirst({ where: {
        assetId: asset.id, releasePending: true,
        booking: { startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt } },
      }, select: { id: true } })
      return { buildingId: asset.buildingId, available: !conflict && !held && slot.endsAt > new Date() }
    }))
    const previewBuildings = await prisma.building.findMany({ where: { id: { in: [...new Set(pool.map((asset) => asset.buildingId))] } }, select: { id: true, name: true } })
    const buildingNameById = new Map(previewBuildings.map((building) => [building.id, building.name]))
    const byBuilding = [...new Set(pool.map((asset) => asset.buildingId))].map((buildingId) => ({
      buildingId, buildingName: buildingNameById.get(buildingId) ?? 'Unknown building', total: availability.filter((item) => item.buildingId === buildingId).length,
      available: availability.filter((item) => item.buildingId === buildingId && item.available).length,
    }))
    return reply.status(200).send({ data: { entrants: run.entries.length, poolSize: pool.length, available: availability.filter((item) => item.available).length, byBuilding } })
  })

  // Admin controls for a drawn run. A winner's revocation releases their
  // booking and automatically offers the place to the next eligible entrant.
  fastify.post('/entries/:id/revoke', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const entry = await prisma.ballotEntry.findUnique({ where: { id }, include: { run: { include: { ballot: true } } } })
    if (!entry) return reply.status(404).send({ error: { message: 'Entry not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(entry.run).buildingIds, policyForRun(entry.run).floorIds, policyForRun(entry.run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const outcome = entry.status === 'WON' || entry.status === 'OFFERED'
      ? await declineBallotEntry(id, request.user.id, true)
      : await revokeWaitlistedEntry(id, request.user.id)
    if (!outcome.ok) return reply.status(outcome.status).send({ error: { message: outcome.message, code: outcome.code } })
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.post('/entries/:id/promote', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const entry = await prisma.ballotEntry.findUnique({ where: { id }, include: { run: { include: { ballot: true } } } })
    if (!entry) return reply.status(404).send({ error: { message: 'Entry not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(entry.run).buildingIds, policyForRun(entry.run).floorIds, policyForRun(entry.run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const parsed = z.object({ overrideReason: z.string().trim().min(3).max(500).optional() }).safeParse(request.body ?? {})
    if (!parsed.success) return reply.status(400).send({ error: { message: 'Invalid override reason', code: 'VALIDATION_ERROR' } })
    const outcome = await promoteWaitlistedEntry(id, request.user.id, parsed.data.overrideReason)
    if (!outcome.ok) return reply.status(outcome.status).send({ error: { message: outcome.message, code: outcome.code } })
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.post('/entries/:id/resolve-release', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: { message: 'A reason is required', code: 'VALIDATION_ERROR' } })
    const entry = await prisma.ballotEntry.findUnique({ where: { id }, include: { run: { include: { ballot: true } } } })
    if (!entry) return reply.status(404).send({ error: { message: 'Entry not found', code: 'NOT_FOUND' } })
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!(await canManageBallotScope(request.user.id, isSuperAdmin, policyForRun(entry.run).buildingIds, policyForRun(entry.run).floorIds, policyForRun(entry.run).scopeAllBuildings))) {
      return reply.status(403).send({ error: { message: 'Insufficient permissions', code: 'FORBIDDEN' } })
    }
    const resolved = await resolveBallotRelease(id, request.user.id, parsed.data.reason)
    if (!resolved) return reply.status(409).send({ error: { message: 'Release already resolved', code: 'ALREADY_RESOLVED' } })
    return reply.status(200).send({ data: { ok: true } })
  })

  // ─── User-facing: browse, enter, and see results ───────────────────────────

  // GET /ballots/available — open runs the caller has access to and hasn't yet been resolved for
  fastify.get('/available', { preHandler: [requireAuth] }, async (request, reply) => {
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    const openRuns = await prisma.ballotRun.findMany({
      where: { status: 'OPEN', registrationOpensAt: { lte: new Date() } },
      include: {
        ballot: true,
        entries: { where: { userId: request.user.id }, select: { id: true, status: true, preferredBuildingIds: true, allowOtherBuildings: true } },
      },
      orderBy: { registrationClosesAt: 'asc' },
    })

    const eligible = []
    for (const run of openRuns) {
      if (run.ballot.status !== 'ACTIVE') continue
      if (!isSuperAdmin && !(await hasBallotScopeAccess(request.user.id, policyForRun(run)))) continue
      const pool = await resolveBallotAssetPool(policyForRun(run))
      const buildingIds = [...new Set(pool.map((asset) => asset.buildingId))]
      const accessibleIds: string[] = []
      for (const buildingId of buildingIds) {
        const floors = [...new Set(pool.filter((asset) => asset.buildingId === buildingId).map((asset) => asset.floorId))]
        if (isSuperAdmin || (await Promise.all(floors.map((floorId) => checkGroupAccess(request.user.id, buildingId, floorId)))).some(Boolean)) accessibleIds.push(buildingId)
      }
      if (accessibleIds.length === 0) continue
      const buildings = await prisma.building.findMany({ where: { id: { in: accessibleIds } }, select: { id: true, name: true }, orderBy: { name: 'asc' } })
      eligible.push({ ...run, myEntry: run.entries[0] ?? null, entries: undefined, availableBuildings: buildings })
    }

    return reply.status(200).send({ data: eligible })
  })

  // POST /ballots/runs/:runId/enter — opt in
  fastify.post('/runs/:runId/enter', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const run = await prisma.ballotRun.findUnique({ where: { id: runId }, include: { ballot: true } })
    if (!run) return reply.status(404).send({ error: { message: 'Run not found', code: 'NOT_FOUND' } })
    // <= (not <) so the exact registrationClosesAt instant is already
    // closed — matches the draw-eligibility sweep in lib/ballot.ts, which
    // selects runs via `registrationClosesAt: { lte: new Date() }` (i.e.
    // already eligible to draw at that same instant). "Closes at X" should
    // mean X itself is closed; the stricter `<` here left a one-instant
    // window where a request landing at exactly that millisecond could be
    // accepted into a run the sweep already considers ready to draw.
    if (run.status !== 'OPEN' || run.ballot.status !== 'ACTIVE' || run.registrationOpensAt > new Date() || run.registrationClosesAt <= new Date()) {
      return reply.status(409).send({ error: { message: 'Registration is not open for this run', code: 'REGISTRATION_CLOSED' } })
    }
    const isSuperAdmin = request.user.globalRole === GlobalRole.SUPER_ADMIN
    if (!isSuperAdmin && !(await hasBallotScopeAccess(request.user.id, policyForRun(run)))) {
      return reply.status(403).send({ error: { message: "You do not have access to this ballot's scope", code: 'FORBIDDEN' } })
    }

    const policy = policyForRun(run)
    const parsed = enterBallotSchema.safeParse(request.body ?? {})
    if (!parsed.success) return reply.status(400).send({ error: { message: 'Invalid preferences', code: 'VALIDATION_ERROR', details: parsed.error.flatten() } })
    const { preferredBuildingIds, allowOtherBuildings } = parsed.data
    if (policy.preferenceMode === 'DISABLED' && preferredBuildingIds.length > 0) {
      return reply.status(400).send({ error: { message: 'Building preferences are disabled for this ballot', code: 'PREFERENCES_DISABLED' } })
    }
    if (policy.preferenceMode === 'REQUIRED' && preferredBuildingIds.length === 0) {
      return reply.status(400).send({ error: { message: 'Choose at least one building', code: 'PREFERENCES_REQUIRED' } })
    }
    if (allowOtherBuildings && preferredBuildingIds.length > 0 && !policy.allowUnlistedFallback) {
      return reply.status(400).send({ error: { message: 'Other-building fallback is disabled for this ballot', code: 'FALLBACK_DISABLED' } })
    }
    const pool = await resolveBallotAssetPool(policy)
    if (pool.length === 0) return reply.status(409).send({ error: { message: 'No assets are eligible for this run', code: 'EMPTY_BALLOT_POOL' } })
    for (const buildingId of preferredBuildingIds) {
      const floors = pool.filter((asset) => asset.buildingId === buildingId)
      if (floors.length === 0 || (!isSuperAdmin && !(await Promise.all(floors.map((asset) => checkGroupAccess(request.user.id, buildingId, asset.floorId)))).some(Boolean))) {
        return reply.status(400).send({ error: { message: 'A preferred building is not eligible for this ballot', code: 'INVALID_BUILDING' } })
      }
    }
    if (!allowOtherBuildings && preferredBuildingIds.length === 0) {
      return reply.status(400).send({ error: { message: 'Choose a building or allow any eligible building', code: 'NO_ACCEPTABLE_BUILDING' } })
    }

    try {
      const entry = await prisma.ballotEntry.create({ data: { runId, userId: request.user.id, preferredBuildingIds, allowOtherBuildings } })
      await recordAuditLog(prisma, {
        actorId: request.user.id,
        action: 'ballot_entry.entered',
        resourceType: 'BallotEntry',
        resourceId: entry.id,
        after: { runId, userId: request.user.id, preferredBuildingIds, allowOtherBuildings },
        ipAddress: request.ip,
      }, request.log)
      return reply.status(201).send({ data: entry })
    } catch {
      return reply.status(409).send({ error: { message: 'You have already entered this ballot', code: 'ALREADY_ENTERED' } })
    }
  })

  // DELETE /ballots/runs/:runId/enter — withdraw before the draw
  fastify.delete('/runs/:runId/enter', { preHandler: [requireAuth] }, async (request, reply) => {
    const { runId } = request.params as { runId: string }
    const entry = await prisma.ballotEntry.findUnique({ where: { runId_userId: { runId, userId: request.user.id } } })
    if (!entry) return reply.status(404).send({ error: { message: 'You have not entered this ballot', code: 'NOT_FOUND' } })
    if (entry.status !== 'ENTERED') {
      return reply.status(409).send({ error: { message: 'This ballot has already been drawn', code: 'ALREADY_DRAWN' } })
    }
    // Guarded on status: 'ENTERED', not a bare delete-by-id — the check
    // above reads via a plain findUnique with no lock, so a withdrawal
    // racing the exact moment the draw cron reaches this same entry could
    // otherwise delete a row the draw is mid-way through marking WON/LOST.
    // runDrawForRun's own writes are now guarded the same way (updateMany +
    // status check), so whichever side actually wins the row in the
    // database is the one that takes effect; this one correctly reports
    // "already drawn" instead of silently deleting a just-won entry out
    // from under its own real, already-created booking.
    const withdrawn = await prisma.ballotEntry.deleteMany({ where: { id: entry.id, status: 'ENTERED' } })
    if (withdrawn.count === 0) {
      return reply.status(409).send({ error: { message: 'This ballot has already been drawn', code: 'ALREADY_DRAWN' } })
    }
    await recordAuditLog(prisma, {
      actorId: request.user.id,
      action: 'ballot_entry.withdrawn',
      resourceType: 'BallotEntry',
      resourceId: entry.id,
      before: { runId, userId: request.user.id },
      ipAddress: request.ip,
    }, request.log)
    return reply.status(200).send({ data: { ok: true } })
  })

  // GET /ballots/my-entries — the caller's own entries, any status
  fastify.get('/my-entries', { preHandler: [requireAuth] }, async (request, reply) => {
    const entries = await prisma.ballotEntry.findMany({
      where: { userId: request.user.id },
      include: {
        run: { include: { ballot: { select: { id: true, name: true } } } },
        asset: { select: { id: true, name: true } },
        booking: { select: { id: true, startsAt: true, endsAt: true, status: true, asset: { select: { floor: { select: { buildingId: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
    const waitlistedRunIds = [...new Set(entries.filter((e) => e.status === 'WAITLISTED').map((e) => e.runId))]
    const activeWaitlist = waitlistedRunIds.length === 0 ? [] : await prisma.ballotEntry.findMany({
      where: { runId: { in: waitlistedRunIds }, status: 'WAITLISTED' },
      select: { id: true, runId: true },
      orderBy: [{ runId: 'asc' }, { waitlistPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    })
    const positions = new Map<string, number>()
    const counts = new Map<string, number>()
    for (const entry of activeWaitlist) {
      const position = (counts.get(entry.runId) ?? 0) + 1
      counts.set(entry.runId, position)
      positions.set(entry.id, position)
    }
    const preferredIds = [...new Set(entries.flatMap((entry) => entry.preferredBuildingIds))]
    const preferredBuildings = preferredIds.length
      ? await prisma.building.findMany({ where: { id: { in: preferredIds } }, select: { id: true, name: true } }) : []
    const buildingNameById = new Map(preferredBuildings.map((building) => [building.id, building.name]))
    // A won entry's booking is a real, timezone-resolved instant (unlike
    // slotStartsAt/slotEndsAt below, which are date-only) — attach the same
    // resolvedTimezone every other booking listing exposes (see GET / and
    // /pending-approvals in bookings.ts) so the frontend renders it in the
    // building's own timezone instead of the viewer's browser timezone.
    const tzCache = new Map<string, Promise<string>>()
    const resolveTz = (buildingId: string | null | undefined) => {
      const key = buildingId ?? ''
      if (!tzCache.has(key)) tzCache.set(key, resolveBuildingTimezone(prisma, buildingId))
      return tzCache.get(key)!
    }
    const withTz = await Promise.all(entries.map(async (e) => {
      const preferenceNames = e.preferredBuildingIds.map((id) => buildingNameById.get(id) ?? 'Unavailable building')
      if (!e.booking) return { ...e, preferredBuildingNames: preferenceNames, currentWaitlistPosition: positions.get(e.id) ?? null }
      const resolvedTimezone = await resolveTz(e.booking.asset?.floor?.buildingId)
      const { asset: _bookingAsset, ...booking } = e.booking
      return { ...e, preferredBuildingNames: preferenceNames, currentWaitlistPosition: positions.get(e.id) ?? null, booking: { ...booking, resolvedTimezone } }
    }))
    return reply.status(200).send({ data: withTz })
  })

  // POST /ballots/entries/:id/decline — decline a won assignment
  fastify.post('/entries/:id/decline', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await declineBallotEntry(id, request.user.id)
    if (!outcome.ok) {
      return reply.status(outcome.status).send({ error: { message: outcome.message, code: outcome.code } })
    }
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.post('/entries/:id/accept', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await acceptBallotOffer(id, request.user.id)
    if (!outcome.ok) return reply.status(outcome.status).send({ error: { message: outcome.message, code: outcome.code } })
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.post('/entries/:id/leave-waitlist', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await withdrawFromBallotWaitlist(id, request.user.id)
    if (!outcome.ok) return reply.status(outcome.status).send({ error: { message: outcome.message, code: outcome.code } })
    return reply.status(200).send({ data: { ok: true } })
  })

  fastify.put('/entries/:id/preferences', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const entry = await prisma.ballotEntry.findUnique({ where: { id }, include: { run: { include: { ballot: true } } } })
    if (!entry || entry.userId !== request.user.id) return reply.status(404).send({ error: { message: 'Entry not found', code: 'NOT_FOUND' } })
    if (entry.status !== 'ENTERED' || entry.run.status !== 'OPEN' || entry.run.registrationClosesAt <= new Date()) {
      return reply.status(409).send({ error: { message: 'Preferences are locked after registration closes', code: 'REGISTRATION_CLOSED' } })
    }
    const parsed = enterBallotSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ error: { message: 'Invalid preferences', code: 'VALIDATION_ERROR', details: parsed.error.flatten() } })
    const policy = policyForRun(entry.run)
    if (policy.preferenceMode === 'DISABLED' && parsed.data.preferredBuildingIds.length > 0) return reply.status(400).send({ error: { message: 'Preferences are disabled', code: 'PREFERENCES_DISABLED' } })
    if (policy.preferenceMode === 'REQUIRED' && parsed.data.preferredBuildingIds.length === 0) return reply.status(400).send({ error: { message: 'Choose at least one building', code: 'PREFERENCES_REQUIRED' } })
    if (parsed.data.allowOtherBuildings && parsed.data.preferredBuildingIds.length > 0 && !policy.allowUnlistedFallback) return reply.status(400).send({ error: { message: 'Fallback is disabled', code: 'FALLBACK_DISABLED' } })
    if (!parsed.data.allowOtherBuildings && parsed.data.preferredBuildingIds.length === 0) return reply.status(400).send({ error: { message: 'Choose an acceptable building', code: 'NO_ACCEPTABLE_BUILDING' } })
    const pool = await resolveBallotAssetPool(policy)
    for (const buildingId of parsed.data.preferredBuildingIds) {
      const floors = pool.filter((asset) => asset.buildingId === buildingId)
      if (floors.length === 0 || !(await Promise.all(floors.map((asset) => checkGroupAccess(request.user.id, buildingId, asset.floorId)))).some(Boolean)) {
        return reply.status(400).send({ error: { message: 'A preferred building is not eligible', code: 'INVALID_BUILDING' } })
      }
    }
    const changed = await prisma.ballotEntry.updateMany({
      where: { id, status: 'ENTERED' },
      data: { preferredBuildingIds: parsed.data.preferredBuildingIds, allowOtherBuildings: parsed.data.allowOtherBuildings },
    })
    if (changed.count === 0) return reply.status(409).send({ error: { message: 'Entry already drawn', code: 'ALREADY_DRAWN' } })
    await recordAuditLog(prisma, { actorId: request.user.id, action: 'ballot_entry.preferences_updated', resourceType: 'BallotEntry', resourceId: id, after: parsed.data, ipAddress: request.ip }, request.log)
    return reply.status(200).send({ data: { ok: true } })
  })
}

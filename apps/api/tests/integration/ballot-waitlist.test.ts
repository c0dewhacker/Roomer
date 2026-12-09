import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'

// The ballot module loads the validated API environment at import time.
process.env.SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'

const { prisma } = await import('../../src/lib/prisma.js')
const { hasBlockingOverlap, lockAssetForBooking } = await import('../../src/lib/booking.js')
const { acceptBallotOffer, declineBallotEntry, promoteWaitlistedEntry, revokeWaitlistedEntry, runDrawForRun } = await import('../../src/lib/ballot.js')
const { getBoss } = await import('../../src/lib/queue.js')

test.before(async () => { await getBoss().start(); await getBoss().createQueue('send-notification') })
test.after(async () => { await getBoss().stop(); await prisma.$disconnect() })

test('a promoted entrant can decline and pass the place to the next waitlisted person', async () => {
  const suffix = randomUUID()
  const users = await Promise.all(['winner', 'first', 'second', 'third', 'fourth'].map((name) =>
    prisma.user.create({ data: { email: `${name}-${suffix}@example.test`, displayName: name } }),
  ))
  const [winner, first, second, third, fourth] = users
  const org = await prisma.organisation.create({ data: { name: `Ballot test ${suffix}`, slug: `ballot-${suffix}` } })
  const building = await prisma.building.create({ data: { organisationId: org.id, name: 'Test building', timezone: 'UTC' } })
  const floor = await prisma.floor.create({ data: { buildingId: building.id, name: 'Test floor' } })
  const category = await prisma.assetCategory.create({ data: { name: `Ballot test ${suffix}` } })
  const assets = await Promise.all(['A', 'B'].map((name) => prisma.asset.create({
    data: { categoryId: category.id, floorId: floor.id, name, amenities: [], isBookable: true, bookingStatus: 'OPEN' },
  })))
  const ballot = await prisma.ballot.create({
    data: { name: 'Test ballot', createdByUserId: winner.id, floorIds: [floor.id], frequency: 'ONCE', slotStartTime: '09:00', slotEndTime: '17:00' },
  })
  const run = await prisma.ballotRun.create({
    data: {
      ballotId: ballot.id, status: 'DRAWN', registrationOpensAt: new Date('2034-12-01T00:00:00Z'),
      registrationClosesAt: new Date('2034-12-31T00:00:00Z'),
      slotStartsAt: new Date('2035-01-01T00:00:00Z'), slotEndsAt: new Date('2035-01-01T00:00:00Z'),
    },
  })
  const booking = await prisma.booking.create({
    data: { userId: winner.id, assetId: assets[0].id, startsAt: new Date('2035-01-01T09:00:00Z'), endsAt: new Date('2035-01-01T17:00:00Z') },
  })
  const won = await prisma.ballotEntry.create({
    data: { runId: run.id, userId: winner.id, status: 'WON', assetId: assets[0].id, bookingId: booking.id },
  })
  const waitlisted = await Promise.all([first, second, third, fourth].map((user, index) =>
    prisma.ballotEntry.create({ data: { runId: run.id, userId: user.id, status: 'WAITLISTED', waitlistPosition: index + 1 } }),
  ))

  try {
    await prisma.ballot.update({ where: { id: ballot.id }, data: { weightingEnabled: true } })
    await prisma.ballotUserStreak.create({ data: { ballotId: ballot.id, userId: third.id, consecutiveLosses: 2 } })
    assert.deepEqual(await promoteWaitlistedEntry(waitlisted[2].id, winner.id, 'Manual allocation to a specific eligible entrant'), { ok: true })
    const promoted = await prisma.ballotEntry.findUniqueOrThrow({ where: { id: waitlisted[2].id }, include: { booking: true } })
    assert.equal(promoted.status, 'WON')
    assert.equal(promoted.assetId, assets[1].id)
    assert.equal(promoted.booking?.status, 'CONFIRMED')
    assert.equal((await prisma.ballotUserStreak.findUniqueOrThrow({ where: { ballotId_userId: { ballotId: ballot.id, userId: third.id } } })).consecutiveLosses, 0)

    assert.deepEqual(await declineBallotEntry(promoted.id, third.id), { ok: true })
    const firstAfter = await prisma.ballotEntry.findUniqueOrThrow({ where: { id: waitlisted[0].id }, include: { booking: true } })
    assert.equal(firstAfter.status, 'WON')
    assert.equal(firstAfter.assetId, assets[1].id)
    assert.equal(firstAfter.booking?.status, 'CONFIRMED')
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: waitlisted[1].id } })).status, 'WAITLISTED')

    assert.deepEqual(await declineBallotEntry(won.id, winner.id), { ok: true })
    const secondAfter = await prisma.ballotEntry.findUniqueOrThrow({ where: { id: waitlisted[1].id }, include: { booking: true } })
    assert.equal(secondAfter.status, 'WON')
    assert.equal(secondAfter.assetId, assets[0].id)
    assert.equal(secondAfter.booking?.status, 'CONFIRMED')

    assert.deepEqual(await revokeWaitlistedEntry(waitlisted[3].id, winner.id), { ok: true })
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: waitlisted[3].id } })).status, 'REVOKED')

    const secondRun = await prisma.ballotRun.create({
      data: {
        ballotId: ballot.id, registrationOpensAt: new Date('2035-01-15T00:00:00Z'),
        registrationClosesAt: new Date('2035-01-31T00:00:00Z'),
        slotStartsAt: new Date('2035-02-01T00:00:00Z'), slotEndsAt: new Date('2035-02-01T00:00:00Z'),
      },
    })
    await prisma.ballotEntry.createMany({ data: users.map((user) => ({ runId: secondRun.id, userId: user.id })) })
    await runDrawForRun(secondRun.id, winner.id)
    const drawEntries = await prisma.ballotEntry.findMany({ where: { runId: secondRun.id } })
    assert.equal(drawEntries.filter((entry) => entry.status === 'WON').length, 2)
    assert.deepEqual(
      drawEntries.filter((entry) => entry.status === 'WAITLISTED').map((entry) => entry.waitlistPosition).sort(),
      [1, 2, 3],
    )

    // With admin approval required, giving up a place leaves the waitlist
    // unchanged until an admin explicitly promotes an entrant.
    await prisma.ballot.update({ where: { id: ballot.id }, data: { autoPromoteWaitlist: false } })
    await prisma.user.update({ where: { id: winner.id }, data: { globalRole: 'SUPER_ADMIN' } })
    await prisma.userResourceRole.create({ data: {
      userId: second.id, role: 'FLOOR_MANAGER', scopeType: 'FLOOR', floorId: floor.id,
    } })
    const manualRun = await prisma.ballotRun.create({ data: {
      ballotId: ballot.id, status: 'DRAWN', registrationOpensAt: new Date('2035-02-15T00:00:00Z'),
      registrationClosesAt: new Date('2035-02-28T00:00:00Z'),
      slotStartsAt: new Date('2035-03-01T00:00:00Z'), slotEndsAt: new Date('2035-03-01T00:00:00Z'),
    } })
    const manualBooking = await prisma.booking.create({ data: {
      userId: winner.id, assetId: assets[0].id,
      startsAt: new Date('2035-03-01T09:00:00Z'), endsAt: new Date('2035-03-01T17:00:00Z'),
    } })
    const manualWinner = await prisma.ballotEntry.create({ data: {
      runId: manualRun.id, userId: winner.id, status: 'WON', assetId: assets[0].id, bookingId: manualBooking.id,
    } })
    const manualCandidate = await prisma.ballotEntry.create({ data: {
      runId: manualRun.id, userId: fourth.id, status: 'WAITLISTED', waitlistPosition: 1,
    } })
    assert.deepEqual(await declineBallotEntry(manualWinner.id, winner.id), { ok: true })
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: manualBooking.id } })).status, 'CANCELLED')
    assert.equal(await prisma.$transaction(async (tx) => {
      await lockAssetForBooking(tx, assets[0].id)
      return hasBlockingOverlap(tx, assets[0].id, manualBooking.startsAt, manualBooking.endsAt)
    }), true)
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: manualCandidate.id } })).status, 'WAITLISTED')
    const alerts = await prisma.$queryRaw<Array<{ userId: string }>>`
      SELECT data->>'userId' AS "userId" FROM pgboss.job
      WHERE data->>'type' = 'BALLOT_PLACE_RELEASED'
        AND data->>'ballotEntryId' = ${manualWinner.id}
    `
    assert.deepEqual(new Set(alerts.map((alert) => alert.userId)), new Set([winner.id, second.id]))
    assert.deepEqual(await promoteWaitlistedEntry(manualCandidate.id, winner.id), { ok: true })
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: manualCandidate.id } })).status, 'WON')

    // A promoted entrant receives the same expiring offer and acceptance path
    // as someone chosen in the original draw.
    await prisma.ballot.update({ where: { id: ballot.id }, data: { winnerResponse: 'OFFER', autoPromoteWaitlist: true } })
    const offerRun = await prisma.ballotRun.create({ data: {
      ballotId: ballot.id, status: 'DRAWN', registrationOpensAt: new Date('2035-03-15T00:00:00Z'),
      registrationClosesAt: new Date('2035-03-31T00:00:00Z'),
      slotStartsAt: new Date('2035-04-01T00:00:00Z'), slotEndsAt: new Date('2035-04-01T00:00:00Z'),
    } })
    const originalOffer = await prisma.booking.create({ data: {
      userId: winner.id, assetId: assets[0].id,
      startsAt: new Date('2035-04-01T09:00:00Z'), endsAt: new Date('2035-04-01T17:00:00Z'), status: 'BALLOT_OFFERED',
    } })
    const offeredWinner = await prisma.ballotEntry.create({ data: {
      runId: offerRun.id, userId: winner.id, status: 'OFFERED', assetId: assets[0].id,
      bookingId: originalOffer.id, offerExpiresAt: new Date('2035-03-31T00:00:00Z'),
    } })
    const nextOffer = await prisma.ballotEntry.create({ data: {
      runId: offerRun.id, userId: first.id, status: 'WAITLISTED', waitlistPosition: 1,
    } })
    assert.deepEqual(await declineBallotEntry(offeredWinner.id, winner.id), { ok: true })
    const promotedOffer = await prisma.ballotEntry.findUniqueOrThrow({ where: { id: nextOffer.id }, include: { booking: true } })
    assert.equal(promotedOffer.status, 'OFFERED')
    assert.equal(promotedOffer.booking?.status, 'BALLOT_OFFERED')
    assert.ok(promotedOffer.offerExpiresAt && promotedOffer.offerExpiresAt > new Date())
    assert.deepEqual(await acceptBallotOffer(nextOffer.id, first.id), { ok: true })
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: nextOffer.id }, include: { booking: true } })).booking?.status, 'CONFIRMED')

    // Resume a run interrupted after its draw order was saved.
    await prisma.ballot.update({ where: { id: ballot.id }, data: { winnerResponse: 'IMMEDIATE' } })
    const interrupted = await prisma.ballotRun.create({ data: {
      ballotId: ballot.id, status: 'DRAWN', drawnAt: new Date(),
      registrationOpensAt: new Date('2035-04-15T00:00:00Z'),
      registrationClosesAt: new Date('2035-04-30T00:00:00Z'),
      slotStartsAt: new Date('2035-05-01T00:00:00Z'), slotEndsAt: new Date('2035-05-01T00:00:00Z'),
    } })
    await prisma.ballotEntry.create({ data: { runId: interrupted.id, userId: first.id, status: 'WAITLISTED', waitlistPosition: 1, drawOrder: 1 } })
    const pending = await prisma.ballotEntry.create({ data: { runId: interrupted.id, userId: second.id, status: 'ENTERED', drawOrder: 2 } })
    await runDrawForRun(interrupted.id)
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: pending.id } })).status, 'WON')
    assert.equal((await prisma.ballotRun.findUniqueOrThrow({ where: { id: interrupted.id } })).status, 'DRAWN')
  } finally {
    await prisma.ballot.delete({ where: { id: ballot.id } })
    await prisma.booking.deleteMany({ where: { userId: { in: users.map((user) => user.id) } } })
    await prisma.asset.deleteMany({ where: { id: { in: assets.map((asset) => asset.id) } } })
    await prisma.assetCategory.delete({ where: { id: category.id } })
    await prisma.organisation.delete({ where: { id: org.id } })
    await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } })
  }
})

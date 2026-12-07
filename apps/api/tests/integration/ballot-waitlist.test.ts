import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'

// The ballot module loads the validated API environment at import time.
process.env.SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'

const { prisma } = await import('../../src/lib/prisma.js')
const { declineBallotEntry, promoteWaitlistedEntry, revokeWaitlistedEntry, runDrawForRun } = await import('../../src/lib/ballot.js')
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
    await prisma.organisation.update({ where: { id: org.id }, data: { ballotWeightingEnabled: true } })
    await prisma.ballotUserStreak.create({ data: { ballotId: ballot.id, userId: third.id, consecutiveLosses: 2 } })
    assert.deepEqual(await promoteWaitlistedEntry(waitlisted[2].id, winner.id), { ok: true })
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
  } finally {
    await prisma.ballot.delete({ where: { id: ballot.id } })
    await prisma.booking.deleteMany({ where: { userId: { in: users.map((user) => user.id) } } })
    await prisma.asset.deleteMany({ where: { id: { in: assets.map((asset) => asset.id) } } })
    await prisma.assetCategory.delete({ where: { id: category.id } })
    await prisma.organisation.delete({ where: { id: org.id } })
    await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } })
  }
})

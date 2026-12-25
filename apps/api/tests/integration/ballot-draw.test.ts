import assert from 'node:assert/strict'
import test from 'node:test'
import { app, createOffice, prisma } from './helpers.js'

const { computeNextRunDate, ensureNextBallotRun, promoteWaitlistedEntry, runDrawForRun } = await import('../../src/lib/ballot.js')
const { getBoss } = await import('../../src/lib/queue.js')

test.before(async () => { await getBoss().start(); await getBoss().createQueue('send-notification') })
test.after(async () => { await getBoss().stop(); await app.close(); await prisma.$disconnect() })

const slotDate = new Date('2035-01-01T00:00:00Z')

async function openRun(office: { floor: { id: string } }, createdByUserId: string) {
  const ballot = await prisma.ballot.create({ data: {
    name: 'Test ballot', createdByUserId, floorIds: [office.floor.id], frequency: 'ONCE', slotStartTime: '09:00', slotEndTime: '17:00',
  } })
  const run = await prisma.ballotRun.create({ data: {
    ballotId: ballot.id, status: 'OPEN', registrationOpensAt: new Date('2034-12-01T00:00:00Z'), registrationClosesAt: new Date(),
    slotStartsAt: slotDate, slotEndsAt: slotDate,
  } })
  return { ballot, run }
}

test('a blocked account does not win a desk or get one from the waitlist', async () => {
  const office = await createOffice(['blocked', 'active'])
  const { ballot, run } = await openRun(office, office.users.active.id)
  try {
    await prisma.user.update({ where: { id: office.users.blocked.id }, data: { accountStatus: 'BLOCKED' } })
    const blocked = await prisma.ballotEntry.create({ data: { runId: run.id, userId: office.users.blocked.id } })
    const active = await prisma.ballotEntry.create({ data: { runId: run.id, userId: office.users.active.id } })
    await runDrawForRun(run.id)
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: blocked.id } })).status, 'REVOKED')
    assert.equal((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: active.id } })).status, 'WON')

    await prisma.ballotEntry.update({ where: { id: blocked.id }, data: { status: 'WAITLISTED', waitlistPosition: 1 } })
    const promoted = await promoteWaitlistedEntry(blocked.id, office.users.active.id)
    assert.equal(promoted.ok, false)
    assert.equal(!promoted.ok && promoted.code, 'USER_BLOCKED')
  } finally { await prisma.ballot.delete({ where: { id: ballot.id } }); await office.cleanUp() }
})

test('a draw respects the one booking per zone group rule', async () => {
  const office = await createOffice(['holder'])
  const group = await prisma.zoneGroup.create({ data: { floorId: office.floor.id, name: 'Window desks' } })
  await prisma.zone.update({ where: { id: office.zone.id }, data: { zoneGroupId: group.id } })
  const second = await prisma.asset.create({ data: {
    categoryId: office.desk.categoryId, floorId: office.floor.id, primaryZoneId: office.zone.id, name: 'Second', amenities: [], isBookable: true, bookingStatus: 'OPEN',
  } })
  const { ballot, run } = await openRun(office, office.users.holder.id)
  try {
    await prisma.booking.create({ data: {
      userId: office.users.holder.id, assetId: second.id, startsAt: new Date('2035-01-01T09:00:00Z'), endsAt: new Date('2035-01-01T12:00:00Z'),
    } })
    const entry = await prisma.ballotEntry.create({ data: { runId: run.id, userId: office.users.holder.id } })
    await runDrawForRun(run.id)
    assert.notEqual((await prisma.ballotEntry.findUniqueOrThrow({ where: { id: entry.id } })).status, 'WON')
    assert.equal(await prisma.booking.count({ where: { userId: office.users.holder.id } }), 1)
  } finally {
    await prisma.ballot.delete({ where: { id: ballot.id } })
    await prisma.asset.delete({ where: { id: second.id } })
    await office.cleanUp()
  }
})

test('a recurring ballot closes at midnight in its own building, once per cycle', async () => {
  const office = await createOffice(['admin'])
  await prisma.building.update({ where: { id: office.building.id }, data: { timezone: 'Australia/Sydney' } })
  const ballot = await prisma.ballot.create({ data: {
    name: 'Weekly', createdByUserId: office.users.admin.id, floorIds: [office.floor.id], frequency: 'WEEKLY', dayOfWeek: 1, slotStartTime: '09:00', slotEndTime: '17:00',
  } })
  try {
    assert.equal(await ensureNextBallotRun(ballot.id, { force: true }), true)
    const run = await prisma.ballotRun.findFirstOrThrow({ where: { ballotId: ballot.id } })
    const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Sydney', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .format(run.registrationClosesAt)
    assert.match(local, /Mon.*00:00/)
    assert.equal(await ensureNextBallotRun(ballot.id, { force: true }), false)
  } finally { await prisma.ballot.delete({ where: { id: ballot.id } }); await office.cleanUp() }
})

test('the next monthly draw does not skip a month from the 31st', () => {
  const next = (today: string) => computeNextRunDate('MONTHLY', null, 15, new Date(`${today}T00:00:00Z`)).toISOString().slice(0, 10)
  assert.equal(next('2035-01-30'), '2035-02-15')
  assert.equal(next('2035-01-14'), '2035-01-15')
  assert.equal(next('2035-01-15'), '2035-02-15')
})

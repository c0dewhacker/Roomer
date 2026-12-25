import assert from 'node:assert/strict'
import test from 'node:test'
import { app, createOffice, nextWeek, prisma } from './helpers.js'

const { getBoss, handleAutoRejectPendingApprovals, handleReleaseNoShows } = await import('../../src/lib/queue.js')

test.before(async () => { await getBoss().start(); await getBoss().createQueue('send-notification') })
test.after(async () => { await app.close(); await prisma.$disconnect() })

const slot = () => ({ startsAt: nextWeek('09:00'), endsAt: nextWeek('17:00') })

async function notificationsFor(key: 'bookingId' | 'queueEntryId', id: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ type: string }>>`
    SELECT data->>'type' AS type FROM pgboss.job WHERE name = 'send-notification' AND data->>${key} = ${id} ORDER BY created_on`
  return rows.map((r) => r.type)
}

const promotedEntry = (userId: string, assetId: string, claimToken?: string) => prisma.queueEntry.create({
  data: {
    userId, assetId, claimToken, status: 'PROMOTED', position: 1,
    wantedStartsAt: slot().startsAt, wantedEndsAt: slot().endsAt,
    expiresAt: slot().startsAt, claimDeadline: new Date(Date.now() + 60 * 60 * 1000),
  },
})
const waitingEntry = (userId: string, assetId: string, position: number) => prisma.queueEntry.create({
  data: {
    userId, assetId, status: 'WAITING', position,
    wantedStartsAt: slot().startsAt, wantedEndsAt: slot().endsAt, expiresAt: slot().startsAt,
  },
})

test('claiming from the waitlist needs approval where a direct booking would', async () => {
  const office = await createOffice(['admin', 'waiter'], { zone: { requiresApproval: true } })
  try {
    const entry = await promotedEntry(office.users.waiter.id, office.desk.id)
    const claimed = await office.as('waiter', 'POST', `/queue/${entry.id}/claim`)
    assert.equal(claimed.status, 201, JSON.stringify(claimed.body))
    assert.equal(claimed.body.data.booking.status, 'PENDING_APPROVAL')
    assert.ok(claimed.body.data.booking.approvalExpiresAt)
    const types = await notificationsFor('bookingId', claimed.body.data.booking.id)
    assert.ok(types.includes('BOOKING_PENDING_APPROVAL'))
    assert.ok(!types.includes('BOOKING_CONFIRMED'))

    await office.as('waiter', 'DELETE', `/bookings/${claimed.body.data.booking.id}`)
    const byLink = await promotedEntry(office.users.waiter.id, office.desk.id, `token-${office.desk.id}`)
    const res = await app.inject({ method: 'POST', url: '/api/v1/queue/claim-by-token', payload: { token: byLink.claimToken } })
    assert.equal(res.statusCode, 201, res.body)
    assert.equal(res.json().data.booking.status, 'PENDING_APPROVAL')
  } finally { await office.cleanUp() }
})

test('claiming where no approval is needed still confirms at once', async () => {
  const office = await createOffice(['waiter'], { zone: { requiresApproval: false } })
  try {
    const entry = await promotedEntry(office.users.waiter.id, office.desk.id)
    const claimed = await office.as('waiter', 'POST', `/queue/${entry.id}/claim`)
    assert.equal(claimed.body.data.booking.status, 'CONFIRMED')
    assert.deepEqual(await notificationsFor('bookingId', claimed.body.data.booking.id), ['BOOKING_CONFIRMED'])
  } finally { await office.cleanUp() }
})

test('an owner offering their desk to the only waiter does not skip approval', async () => {
  const office = await createOffice(['admin', 'waiter'], { zone: { requiresApproval: true } })
  try {
    await waitingEntry(office.users.waiter.id, office.desk.id, 1)
    const res = await office.as('admin', 'POST', `/assets/${office.desk.id}/make-available`)
    assert.equal(res.body.data.action, 'pending_approval', JSON.stringify(res.body))
    const booking = await prisma.booking.findFirstOrThrow({ where: { assetId: office.desk.id } })
    assert.equal(booking.status, 'PENDING_APPROVAL')
  } finally { await office.cleanUp() }
})

test('moving an approved booking needs a new approval, shortening it does not', async () => {
  const office = await createOffice(['admin', 'booker'], { zone: { requiresApproval: true } })
  try {
    const booking = await prisma.booking.create({
      data: { ...slot(), userId: office.users.booker.id, assetId: office.desk.id, approvedAt: new Date(), approvedByUserId: office.users.admin.id },
    })
    const shorter = await office.as('booker', 'PATCH', `/bookings/${booking.id}`, { endsAt: nextWeek('16:00').toISOString() })
    assert.equal(shorter.body.data.status, 'CONFIRMED', JSON.stringify(shorter.body))

    const moved = await office.as('booker', 'PATCH', `/bookings/${booking.id}`, { endsAt: nextWeek('18:00').toISOString() })
    assert.equal(moved.body.data.status, 'PENDING_APPROVAL', JSON.stringify(moved.body))
    assert.equal(moved.body.data.approvedByUserId, null)
    assert.ok((await notificationsFor('bookingId', booking.id)).includes('BOOKING_PENDING_APPROVAL'))

    assert.equal((await office.as('admin', 'POST', `/bookings/${booking.id}/approve`)).status, 200)
    // The admin is an approver, so their own change to someone's booking stands.
    const byAdmin = await office.as('admin', 'PATCH', `/bookings/${booking.id}`, { endsAt: nextWeek('18:30').toISOString() })
    assert.equal(byAdmin.body.data.status, 'CONFIRMED', JSON.stringify(byAdmin.body))
    assert.equal(byAdmin.body.data.approvedByUserId, office.users.admin.id)

    const notes = await office.as('booker', 'PATCH', `/bookings/${booking.id}`, { notes: 'Window seat' })
    assert.equal(notes.body.data.status, 'CONFIRMED')
  } finally { await office.cleanUp() }
})

test('declining one moved occurrence leaves the rest of its series alone', async () => {
  const office = await createOffice(['admin', 'booker'], { zone: { requiresApproval: true } })
  try {
    const rule = await prisma.recurringBookingRule.create({
      data: {
        userId: office.users.booker.id, assetId: office.desk.id, frequency: 'DAILY', startTime: '09:00', endTime: '10:00',
        firstDate: nextWeek('00:00'), lastDate: nextWeek('00:00'),
      },
    })
    const occurrences = await Promise.all(['09', '11', '13'].map((hour) => prisma.booking.create({
      data: {
        userId: office.users.booker.id, assetId: office.desk.id, recurringRuleId: rule.id,
        startsAt: nextWeek(`${hour}:00`), endsAt: nextWeek(`${hour}:30`),
      },
    })))
    const statusOf = async (id: string) => (await prisma.booking.findUniqueOrThrow({ where: { id } })).status
    for (const [i, start] of [[0, '08:00'], [1, '10:45']] as const) {
      const moved = await office.as('booker', 'PATCH', `/bookings/${occurrences[i].id}`, { startsAt: nextWeek(start).toISOString() })
      assert.equal(moved.body.data.status, 'PENDING_APPROVAL', JSON.stringify(moved.body))
    }

    assert.equal((await office.as('admin', 'POST', `/bookings/${occurrences[0].id}/reject`)).status, 200)
    assert.deepEqual(await Promise.all(occurrences.map((o) => statusOf(o.id))), ['CANCELLED', 'PENDING_APPROVAL', 'CONFIRMED'])

    // The sweep that declines unanswered requests follows the same rule.
    await prisma.booking.update({ where: { id: occurrences[1].id }, data: { approvalExpiresAt: new Date(Date.now() - 1000) } })
    await handleAutoRejectPendingApprovals()
    assert.deepEqual(await Promise.all(occurrences.map((o) => statusOf(o.id))), ['CANCELLED', 'CANCELLED', 'CONFIRMED'])
    assert.equal((await prisma.recurringBookingRule.findUniqueOrThrow({ where: { id: rule.id } })).status, 'ACTIVE')
  } finally { await office.cleanUp() }
})

test('leaving the waitlist while holding an offer passes it to the next person', async () => {
  const office = await createOffice(['first', 'second', 'third'])
  try {
    const first = await promotedEntry(office.users.first.id, office.desk.id)
    const second = await waitingEntry(office.users.second.id, office.desk.id, 1)
    const third = await waitingEntry(office.users.third.id, office.desk.id, 2)

    assert.equal((await office.as('first', 'DELETE', `/queue/${first.id}`)).status, 200)
    const after = await prisma.queueEntry.findUniqueOrThrow({ where: { id: second.id } })
    assert.equal(after.status, 'PROMOTED')
    assert.ok(after.claimToken && after.claimDeadline)
    assert.deepEqual(await notificationsFor('queueEntryId', second.id), ['QUEUE_PROMOTED'])
    const last = await prisma.queueEntry.findUniqueOrThrow({ where: { id: third.id } })
    assert.deepEqual([last.status, last.position], ['WAITING', 1])
  } finally { await office.cleanUp() }
})

test('leaving the waitlist while still waiting promotes nobody', async () => {
  const office = await createOffice(['first', 'second'])
  try {
    const first = await waitingEntry(office.users.first.id, office.desk.id, 1)
    const second = await waitingEntry(office.users.second.id, office.desk.id, 2)
    assert.equal((await office.as('first', 'DELETE', `/queue/${first.id}`)).status, 200)
    const after = await prisma.queueEntry.findUniqueOrThrow({ where: { id: second.id } })
    assert.deepEqual([after.status, after.position], ['WAITING', 1])
  } finally { await office.cleanUp() }
})

test('the no-show sweep spares a booking made after its start time', async () => {
  const office = await createOffice(['late', 'absent'], { building: { noShowReleaseEnabled: true } })
  try {
    const now = Date.now()
    const times = { startsAt: new Date(now - 6 * 60 * 60 * 1000), endsAt: new Date(now + 60 * 60 * 1000) }
    const justBooked = await prisma.booking.create({ data: { ...times, userId: office.users.late.id, assetId: office.desk.id } })
    const other = await prisma.asset.create({
      data: { categoryId: (await prisma.asset.findUniqueOrThrow({ where: { id: office.desk.id } })).categoryId, floorId: office.floor.id, name: 'Other', amenities: [], isBookable: true },
    })
    const missed = await prisma.booking.create({
      data: {
        userId: office.users.absent.id, assetId: other.id, createdAt: new Date(now - 48 * 60 * 60 * 1000),
        startsAt: new Date(now - 25 * 60 * 60 * 1000), endsAt: times.endsAt,
      },
    })
    await handleReleaseNoShows()
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: justBooked.id } })).status, 'CONFIRMED')
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: missed.id } })).noShow, true)
    await prisma.asset.delete({ where: { id: other.id } })
  } finally { await office.cleanUp() }
})

test('a part-booked desk is offered for its free hours, a fully booked one is not', async () => {
  const office = await createOffice(['admin', 'other', 'viewer'], { building: { workingHoursStart: '07:00', workingHoursEnd: '19:00' } })
  try {
    const date = nextWeek('00:00').toISOString().slice(0, 10)
    const view = async (name: 'other' | 'viewer') => {
      const res = await office.as(name, 'GET', `/floors/${office.floor.id}/availability?date=${date}`)
      assert.equal(res.status, 200, JSON.stringify(res.body))
      assert.deepEqual([res.body.data.workingHours.start, res.body.data.workingHours.end], ['07:00', '19:00'])
      return res.body.data.zones[0].assets[0]
    }
    assert.equal((await view('viewer')).bookingStatus, 'available')

    await prisma.booking.create({
      data: { userId: office.users.other.id, assetId: office.desk.id, startsAt: nextWeek('07:00'), endsAt: nextWeek('13:00') },
    })
    const partly = await view('viewer')
    assert.equal(partly.bookingStatus, 'partial')
    assert.deepEqual(partly.freeSlots, [{ startsAt: nextWeek('13:00').toISOString(), endsAt: nextWeek('19:00').toISOString() }])
    assert.equal((await view('other')).bookingStatus, 'mine')
    const booked = await office.as('viewer', 'POST', '/bookings', { assetId: office.desk.id, ...partly.freeSlots[0] })
    assert.equal(booked.status, 201, JSON.stringify(booked.body))

    // Someone who may not book the desk at all is not shown free hours.
    await prisma.booking.delete({ where: { id: booked.body.data.id } })
    await prisma.asset.update({ where: { id: office.desk.id }, data: { bookingStatus: 'RESTRICTED' } })
    assert.equal((await view('viewer')).bookingStatus, 'booked')

    await prisma.asset.update({ where: { id: office.desk.id }, data: { bookingStatus: 'OPEN' } })
    await prisma.booking.updateMany({ where: { assetId: office.desk.id }, data: { endsAt: nextWeek('19:00') } })
    assert.equal((await view('viewer')).bookingStatus, 'booked')
  } finally { await office.cleanUp() }
})

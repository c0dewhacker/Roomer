import assert from 'node:assert/strict'
import test from 'node:test'
import { app, createOffice, nextWeek, prisma } from './helpers.js'

const { assertUnderBookingQuota } = await import('../../src/lib/booking.js')

test.after(async () => { await app.close(); await prisma.$disconnect() })

const DAY = 24 * 60 * 60 * 1000
const date = (at: Date) => at.toISOString().slice(0, 10)

test('a booking must start today or later and end inside the booking window', async () => {
  const office = await createOffice(['booker'])
  try {
    const book = (startsAt: Date, endsAt: Date) => office.as('booker', 'POST', '/bookings', {
      assetId: office.desk.id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
    })
    const past = await book(new Date(Date.now() - 30 * DAY), nextWeek('17:00'))
    assert.equal(past.status, 400)
    assert.equal(past.body.error.code, 'STARTS_IN_PAST')

    const tooLong = await book(nextWeek('09:00'), new Date(nextWeek('17:00').getTime() + 60 * DAY))
    assert.equal(tooLong.status, 400)
    assert.equal(tooLong.body.error.code, 'BOOKING_TOO_LONG')

    const fine = await book(nextWeek('09:00'), new Date(nextWeek('17:00').getTime() + DAY))
    assert.equal(fine.status, 201, JSON.stringify(fine.body))

    const stretched = await office.as('booker', 'PATCH', `/bookings/${fine.body.data.id}`, {
      endsAt: new Date(nextWeek('17:00').getTime() + 60 * DAY).toISOString(),
    })
    assert.equal(stretched.status, 400)
    assert.equal(stretched.body.error.code, 'BOOKING_TOO_LONG')
  } finally { await office.cleanUp() }
})

test('a multi-day booking still has to arrive and leave within enforced working hours', async () => {
  const office = await createOffice(['booker'], { building: { workingHoursStart: '08:00', workingHoursEnd: '18:00' } })
  try {
    const { isWithinWorkingHours } = await import('../../src/lib/timezone.js')
    const at = (day: number, time: string) => new Date(nextWeek(time).getTime() + day * DAY)
    assert.equal(isWithinWorkingHours(at(0, '09:00'), at(2, '17:00'), 'UTC', '08:00', '18:00'), true)
    assert.equal(isWithinWorkingHours(at(0, '03:00'), at(2, '17:00'), 'UTC', '08:00', '18:00'), false)
    assert.equal(isWithinWorkingHours(at(0, '09:00'), at(2, '23:00'), 'UTC', '08:00', '18:00'), false)
  } finally { await office.cleanUp() }
})

test('a recurring series counts as one booking towards the limit', async () => {
  const office = await createOffice(['booker'])
  try {
    const userId = office.users.booker.id
    // The limit itself is organisation-wide, so it is stubbed here rather than
    // changed under the tests running alongside this one.
    const withLimit = (limit: number) => ({
      organisation: { findFirst: async () => ({ maxBookingsPerUser: limit }) }, booking: prisma.booking,
    }) as unknown as Parameters<typeof assertUnderBookingQuota>[0]

    const series = await office.as('booker', 'POST', '/recurring-bookings', {
      assetId: office.desk.id, frequency: 'DAILY', startTime: '09:00', endTime: '12:00',
      firstDate: date(nextWeek('00:00')), lastDate: date(new Date(nextWeek('00:00').getTime() + 6 * DAY)),
    })
    assert.equal(series.status, 201, JSON.stringify(series.body))
    assert.equal(await prisma.booking.count({ where: { userId } }), 7)

    assert.deepEqual(await assertUnderBookingQuota(withLimit(2), userId, false), { ok: true })
    const refused = await assertUnderBookingQuota(withLimit(1), userId, false)
    assert.equal(refused.ok, false)

    // Reaching the default limit of 5 also stops a new series.
    for (let day = 0; day < 4; day++) {
      await prisma.booking.create({ data: {
        userId, assetId: office.desk.id,
        startsAt: new Date(nextWeek('13:00').getTime() + day * DAY), endsAt: new Date(nextWeek('14:00').getTime() + day * DAY),
      } })
    }
    const another = await office.as('booker', 'POST', '/recurring-bookings', {
      assetId: office.desk.id, frequency: 'DAILY', startTime: '15:00', endTime: '16:00',
      firstDate: date(nextWeek('00:00')), lastDate: date(new Date(nextWeek('00:00').getTime() + DAY)),
    })
    assert.equal(another.status, 409, JSON.stringify(another.body))
    assert.equal(another.body.error.code, 'MAX_BOOKINGS_EXCEEDED')
  } finally { await office.cleanUp() }
})

test('extending a series keeps its attendee count and is refused on a disabled desk', async () => {
  const office = await createOffice(['booker'])
  try {
    const lastDate = (days: number) => date(new Date(nextWeek('00:00').getTime() + days * DAY))
    const series = await office.as('booker', 'POST', '/recurring-bookings', {
      assetId: office.desk.id, frequency: 'DAILY', startTime: '09:00', endTime: '12:00',
      firstDate: lastDate(0), lastDate: lastDate(1), attendeeCount: 3,
    })
    assert.equal(series.status, 201, JSON.stringify(series.body))
    const rule = await prisma.recurringBookingRule.findFirstOrThrow({ where: { assetId: office.desk.id } })

    await prisma.asset.update({ where: { id: office.desk.id }, data: { bookingStatus: 'DISABLED' } })
    const refused = await office.as('booker', 'PATCH', `/recurring-bookings/${rule.id}`, { lastDate: lastDate(3) })
    assert.ok(refused.status >= 400 && refused.status < 500, JSON.stringify(refused))
    assert.equal(await prisma.booking.count({ where: { recurringRuleId: rule.id } }), 2)

    await prisma.asset.update({ where: { id: office.desk.id }, data: { bookingStatus: 'OPEN' } })
    const extended = await office.as('booker', 'PATCH', `/recurring-bookings/${rule.id}`, { lastDate: lastDate(3) })
    assert.equal(extended.status, 200, JSON.stringify(extended.body))
    const bookings = await prisma.booking.findMany({ where: { recurringRuleId: rule.id } })
    assert.deepEqual(bookings.map((b) => b.attendeeCount), [3, 3, 3, 3])
  } finally { await office.cleanUp() }
})

test('moving a checked-in booking to a later day asks for a new check-in, and notes can be cleared', async () => {
  const office = await createOffice(['booker'])
  try {
    const booking = await prisma.booking.create({ data: {
      userId: office.users.booker.id, assetId: office.desk.id, notes: 'By the window',
      startsAt: new Date(Date.now() - 60 * 1000), endsAt: new Date(Date.now() + 60 * 60 * 1000), checkedInAt: new Date(),
    } })
    const noted = await office.as('booker', 'PATCH', `/bookings/${booking.id}`, { notes: null })
    assert.equal(noted.status, 200, JSON.stringify(noted.body))
    const cleared = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })
    assert.equal(cleared.notes, null)
    assert.ok(cleared.checkedInAt)

    const moved = await office.as('booker', 'PATCH', `/bookings/${booking.id}`, {
      startsAt: nextWeek('09:00').toISOString(), endsAt: nextWeek('17:00').toISOString(),
    })
    assert.equal(moved.status, 200, JSON.stringify(moved.body))
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).checkedInAt, null)
  } finally { await office.cleanUp() }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { noShowGraceStart } from '../src/lib/no-show.js'
import { fullDayHours, fullDayWindow, isWithinWorkingHours } from '../src/lib/timezone.js'

const hours = { start: '07:00', end: '19:00' }

test('a full day fits inside enforced working hours in the building timezone', () => {
  for (const timeZone of ['UTC', 'Australia/Sydney', 'America/Los_Angeles']) {
    const { startsAt, endsAt } = fullDayWindow(2035, 6, 15, timeZone, hours)
    assert.equal(isWithinWorkingHours(startsAt, endsAt, timeZone, hours.start, hours.end), true, timeZone)
  }
  assert.equal(fullDayWindow(2035, 6, 15, 'Australia/Sydney', hours).startsAt.toISOString(), '2035-06-14T21:00:00.000Z')
})

test('an inverted working-hours window falls back to the whole day', () => {
  assert.deepEqual(fullDayHours({ start: '20:00', end: '19:00' }), { start: '00:00', end: '23:59' })
})

const at = (time: string) => new Date(`2035-06-15T${time}:00Z`)
const lastWeek = new Date('2035-06-08T09:00:00Z')

test('no-show grace starts at the booking start for an ordinary booking', () => {
  const booking = { startsAt: at('09:00'), endsAt: at('17:00'), createdAt: lastWeek, approvedAt: null }
  assert.deepEqual(noShowGraceStart(booking, 'UTC', hours), at('09:00'))
})

test('no-show grace starts when a booking is made or approved after its start time', () => {
  const booking = { startsAt: at('07:00'), endsAt: at('19:00'), createdAt: at('12:21'), approvedAt: null }
  assert.deepEqual(noShowGraceStart(booking, 'UTC', hours), at('12:21'))
  assert.deepEqual(noShowGraceStart({ ...booking, approvedAt: at('14:00') }, 'UTC', hours), at('14:00'))
})

test('a booking from midnight is expected at the start of working hours', () => {
  const booking = { startsAt: at('00:00'), endsAt: at('23:59'), createdAt: lastWeek, approvedAt: null }
  assert.deepEqual(noShowGraceStart(booking, 'UTC', hours), at('07:00'))
  const sydney = { ...booking, startsAt: new Date('2035-06-14T14:00:00Z'), endsAt: new Date('2035-06-15T13:59:00Z') }
  assert.deepEqual(noShowGraceStart(sydney, 'Australia/Sydney', hours), new Date('2035-06-14T21:00:00Z'))
  // Ends before the office opens, so there is no later arrival to wait for.
  assert.deepEqual(noShowGraceStart({ ...booking, endsAt: at('05:00') }, 'UTC', hours), at('00:00'))
})

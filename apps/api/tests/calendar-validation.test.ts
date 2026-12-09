import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarDateSchema, clockTimeSchema, createBallotSchema } from '@roomer/shared'

test('calendar dates reject impossible days and leap-year mistakes', () => {
  assert.equal(calendarDateSchema.safeParse('2028-02-29').success, true)
  for (const value of ['2027-02-29', '2027-13-01', '2027-00-01', '2027-04-31']) {
    assert.equal(calendarDateSchema.safeParse(value).success, false, value)
  }
})

test('wall-clock times reject out-of-range hours and minutes', () => {
  assert.equal(clockTimeSchema.safeParse('23:59').success, true)
  for (const value of ['24:00', '12:60', '99:99', '9:00']) {
    assert.equal(clockTimeSchema.safeParse(value).success, false, value)
  }
})

test('single-day ballots require an increasing slot', () => {
  const base = { name: 'Test', floorIds: ['floor'], frequency: 'ONCE' as const }
  assert.equal(createBallotSchema.safeParse({ ...base, slotStartTime: '17:00', slotEndTime: '09:00' }).success, false)
  assert.equal(createBallotSchema.safeParse({ ...base, slotStartTime: '09:00', slotEndTime: '17:00' }).success, true)
})

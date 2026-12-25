import assert from 'node:assert/strict'
import test from 'node:test'
import { freeSlots } from '../src/lib/availability.js'

const at = (time: string) => new Date(`2035-06-15T${time}:00Z`)
const range = (start: string, end: string) => ({ startsAt: at(start), endsAt: at(end) })
const day = range('07:00', '19:00')
const before = new Date('2035-06-14T12:00:00Z')

test('returns the gaps around bookings, in order, whatever order they arrive in', () => {
  assert.deepEqual(freeSlots(day, [range('14:00', '15:00'), range('08:00', '13:00')], before), [
    range('07:00', '08:00'), range('13:00', '14:00'), range('15:00', '19:00'),
  ])
})

test('returns nothing when the working day is covered', () => {
  assert.deepEqual(freeSlots(day, [range('07:00', '19:00')], before), [])
  assert.deepEqual(freeSlots(day, [range('00:00', '23:59')], before), [])
  assert.deepEqual(freeSlots(day, [range('07:00', '14:00'), range('09:00', '10:00'), range('13:00', '19:00')], before), [])
})

test('ignores gaps under half an hour and time already gone', () => {
  assert.deepEqual(freeSlots(day, [range('07:20', '18:45')], before), [])
  assert.deepEqual(freeSlots(day, [range('12:00', '14:00')], at('11:00')), [range('11:00', '12:00'), range('14:00', '19:00')])
  assert.deepEqual(freeSlots(day, [range('07:00', '12:00')], at('20:00')), [])
})

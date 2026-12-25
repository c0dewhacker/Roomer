import assert from 'node:assert/strict'
import test from 'node:test'
import { claimDeadlineFor } from '../src/lib/queue-config.js'

const now = new Date('2035-06-15T08:00:00Z')
const at = (time: string, day = 15) => new Date(`2035-06-${day}T${time}:00Z`)

test('a claim stays open for the organisation\'s claim window', () => {
  const slot = { wantedStartsAt: at('09:00', 18), wantedEndsAt: at('17:00', 18) }
  assert.deepEqual(claimDeadlineFor(slot, 6, now), at('14:00'))
  assert.deepEqual(claimDeadlineFor(slot, 1, now), at('09:00'))
})

test('a long claim window ends when the slot starts, but never leaves less than two hours', () => {
  assert.deepEqual(claimDeadlineFor({ wantedStartsAt: at('13:00'), wantedEndsAt: at('17:00') }, 24, now), at('13:00'))
  assert.deepEqual(claimDeadlineFor({ wantedStartsAt: at('08:30'), wantedEndsAt: at('17:00') }, 24, now), at('10:00'))
  assert.deepEqual(claimDeadlineFor({ wantedStartsAt: at('08:30'), wantedEndsAt: at('09:30') }, 24, now), at('09:30'))
})

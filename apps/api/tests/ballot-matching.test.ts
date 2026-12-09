import assert from 'node:assert/strict'
import test from 'node:test'
import { maximizeBallotPlacements } from '../src/lib/ballot-matching.js'
import { acceptsBuilding, buildingRank } from '../src/lib/ballot-policy.js'
import { createBallotSchema, enterBallotSchema } from '@roomer/shared'

test('maximum placement moves a flexible high-priority entrant to their second choice', () => {
  const matched = maximizeBallotPlacements([['B', 'A'], ['B']])
  assert.deepEqual([...matched].sort(), [[0, 'A'], [1, 'B']])
})

test('strict building choices cannot allocate an unlisted building', () => {
  const entry = { preferredBuildingIds: ['B'], allowOtherBuildings: false }
  assert.equal(acceptsBuilding(entry, 'B'), true)
  assert.equal(acceptsBuilding(entry, 'A'), false)
  assert.equal(buildingRank(entry, 'A'), Number.POSITIVE_INFINITY)
})

test('an unmatched entrant stays unmatched when no acceptable asset exists', () => {
  const matched = maximizeBallotPlacements([['B'], ['B'], ['A']])
  assert.equal(matched.size, 2)
  assert.equal(matched.get(2), 'A')
})

test('entry preferences reject duplicate choices and a ballot rejects impossible wall-clock time', () => {
  assert.equal(enterBallotSchema.safeParse({ preferredBuildingIds: ['B', 'B'], allowOtherBuildings: false }).success, false)
  assert.equal(createBallotSchema.safeParse({ name: 'Parking', buildingIds: ['B'], frequency: 'ONCE', slotStartTime: '25:00' }).success, false)
  assert.equal(createBallotSchema.safeParse({ name: 'Parking', buildingIds: ['B'], frequency: 'ONCE', slotStartTime: '18:00', slotEndTime: '09:00', slotDurationDays: 1 }).success, false)
})

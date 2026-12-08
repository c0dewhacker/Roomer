import type { Ballot, Prisma } from '@prisma/client'

export type BallotPolicy = Pick<Ballot,
  'buildingIds' | 'floorIds' | 'scopeAllBuildings' | 'assetCategoryIds' |
  'slotStartTime' | 'slotEndTime' | 'autoPromoteWaitlist' |
  'allowOutOfOrderPromotion' | 'allowExtraAssetPromotion' |
  'preferenceMode' | 'allowUnlistedFallback' | 'allocationStrategy' |
  'winnerResponse' | 'offerWindowHours' | 'waitlistCloseHoursBeforeStart' |
  'weightingEnabled' | 'weightIncrement' | 'weightCapStreak' | 'weightScope'
>

export function snapshotBallotPolicy(ballot: Ballot, org?: {
  ballotWeightingEnabled: boolean; ballotWeightIncrement: number;
  ballotWeightCapStreak: number; ballotWeightScope: 'PER_BALLOT' | 'GLOBAL'
} | null): BallotPolicy {
  const inherit = ballot.weightingSource === 'ORGANISATION' && !!org
  return {
    buildingIds: ballot.buildingIds, floorIds: ballot.floorIds,
    scopeAllBuildings: ballot.scopeAllBuildings, assetCategoryIds: ballot.assetCategoryIds,
    slotStartTime: ballot.slotStartTime, slotEndTime: ballot.slotEndTime,
    autoPromoteWaitlist: ballot.autoPromoteWaitlist,
    allowOutOfOrderPromotion: ballot.allowOutOfOrderPromotion,
    allowExtraAssetPromotion: ballot.allowExtraAssetPromotion,
    preferenceMode: ballot.preferenceMode, allowUnlistedFallback: ballot.allowUnlistedFallback,
    allocationStrategy: ballot.allocationStrategy, winnerResponse: ballot.winnerResponse,
    offerWindowHours: ballot.offerWindowHours,
    waitlistCloseHoursBeforeStart: ballot.waitlistCloseHoursBeforeStart,
    weightingEnabled: inherit ? org.ballotWeightingEnabled : ballot.weightingEnabled,
    weightIncrement: inherit ? org.ballotWeightIncrement : ballot.weightIncrement,
    weightCapStreak: inherit ? org.ballotWeightCapStreak : ballot.weightCapStreak,
    weightScope: inherit ? org.ballotWeightScope : ballot.weightScope,
  }
}

export function policyForRun(run: { rules: Prisma.JsonValue | null; ballot: Ballot }): BallotPolicy {
  return run.rules ? run.rules as BallotPolicy : snapshotBallotPolicy(run.ballot)
}

export function acceptsBuilding(
  entry: { preferredBuildingIds: string[]; allowOtherBuildings: boolean },
  buildingId: string,
): boolean {
  return entry.preferredBuildingIds.includes(buildingId) || entry.allowOtherBuildings
}

export function buildingRank(
  entry: { preferredBuildingIds: string[]; allowOtherBuildings: boolean },
  buildingId: string,
): number {
  const index = entry.preferredBuildingIds.indexOf(buildingId)
  return index >= 0 ? index : entry.allowOtherBuildings ? entry.preferredBuildingIds.length : Number.POSITIVE_INFINITY
}

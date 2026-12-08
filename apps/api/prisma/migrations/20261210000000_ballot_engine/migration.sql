CREATE TYPE "BallotAllocationStrategy" AS ENUM ('PRIORITY_FIRST', 'MAXIMIZE_PLACEMENTS');
CREATE TYPE "BallotWinnerResponse" AS ENUM ('IMMEDIATE', 'OFFER');
CREATE TYPE "BallotPreferenceMode" AS ENUM ('DISABLED', 'OPTIONAL', 'REQUIRED');
CREATE TYPE "BallotWeightingSource" AS ENUM ('ORGANISATION', 'BALLOT');
ALTER TYPE "BookingStatus" ADD VALUE 'BALLOT_OFFERED';
ALTER TYPE "BallotEntryStatus" ADD VALUE 'OFFERED';
ALTER TYPE "BallotEntryStatus" ADD VALUE 'WITHDRAWN';
ALTER TYPE "BallotEntryStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "BallotEntryStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "NotificationType" ADD VALUE 'BALLOT_OFFERED';
ALTER TYPE "NotificationType" ADD VALUE 'BALLOT_WAITLIST_CLOSED';
ALTER TYPE "NotificationType" ADD VALUE 'BALLOT_RUN_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'BALLOT_OFFER_EXPIRED';
ALTER TYPE "NotificationType" ADD VALUE 'BALLOT_WAITLIST_REVOKED';

ALTER TABLE "Ballot"
  ADD COLUMN "preferenceMode" "BallotPreferenceMode" NOT NULL DEFAULT 'DISABLED',
  ADD COLUMN "allowUnlistedFallback" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allocationStrategy" "BallotAllocationStrategy" NOT NULL DEFAULT 'PRIORITY_FIRST',
  ADD COLUMN "winnerResponse" "BallotWinnerResponse" NOT NULL DEFAULT 'IMMEDIATE',
  ADD COLUMN "allowOutOfOrderPromotion" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "allowExtraAssetPromotion" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "offerWindowHours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "waitlistCloseHoursBeforeStart" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "weightingEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "weightingSource" "BallotWeightingSource" NOT NULL DEFAULT 'ORGANISATION',
  ADD COLUMN "weightIncrement" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
  ADD COLUMN "weightCapStreak" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "weightScope" "BallotWeightScope" NOT NULL DEFAULT 'PER_BALLOT';

ALTER TABLE "BallotRun"
  ADD COLUMN "rules" JSONB,
  ADD COLUMN "waitlistClosedAt" TIMESTAMP(3);

ALTER TABLE "BallotEntry"
  ADD COLUMN "preferredBuildingIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "allowOtherBuildings" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "offerExpiresAt" TIMESTAMP(3),
  ADD COLUMN "releasePending" BOOLEAN NOT NULL DEFAULT false;

-- Keep the previous organisation-level weighting behaviour for ballots that
-- already exist. Newly created ballots use their own explicit policy.
UPDATE "Ballot" AS b SET
  "weightingEnabled" = o."ballotWeightingEnabled",
  "weightIncrement" = o."ballotWeightIncrement",
  "weightCapStreak" = o."ballotWeightCapStreak",
  "weightScope" = o."ballotWeightScope"
FROM "Organisation" AS o;

-- Existing runs keep the rules that were in force when this migration runs.
UPDATE "BallotRun" AS r SET "rules" = jsonb_build_object(
  'buildingIds', b."buildingIds", 'floorIds', b."floorIds",
  'scopeAllBuildings', b."scopeAllBuildings", 'assetCategoryIds', b."assetCategoryIds",
  'slotStartTime', b."slotStartTime", 'slotEndTime', b."slotEndTime",
  'autoPromoteWaitlist', b."autoPromoteWaitlist",
  'allowOutOfOrderPromotion', true, 'allowExtraAssetPromotion', true,
  'preferenceMode', 'DISABLED', 'allowUnlistedFallback', false,
  'allocationStrategy', 'PRIORITY_FIRST', 'winnerResponse', 'IMMEDIATE',
  'offerWindowHours', 24, 'waitlistCloseHoursBeforeStart', 0,
  'weightingEnabled', b."weightingEnabled", 'weightIncrement', b."weightIncrement",
  'weightCapStreak', b."weightCapStreak", 'weightScope', b."weightScope"
) FROM "Ballot" AS b WHERE b.id = r."ballotId";

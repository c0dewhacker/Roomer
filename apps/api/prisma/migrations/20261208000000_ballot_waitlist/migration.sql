ALTER TYPE "BallotEntryStatus" ADD VALUE 'WAITLISTED';
ALTER TYPE "BallotEntryStatus" ADD VALUE 'REVOKED';

ALTER TABLE "BallotEntry" ADD COLUMN "waitlistPosition" INTEGER;

-- The old draw did not save its random order. Preserve existing unsuccessful
-- entries in a stable order by entry time for runs drawn before this change.
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "runId" ORDER BY "createdAt", id) AS position
  FROM "BallotEntry"
  WHERE status = 'LOST'
)
UPDATE "BallotEntry" AS entry
SET "waitlistPosition" = ranked.position,
    status = 'WAITLISTED'
FROM ranked
WHERE entry.id = ranked.id;

CREATE INDEX "BallotEntry_runId_status_waitlistPosition_idx"
  ON "BallotEntry"("runId", status, "waitlistPosition");

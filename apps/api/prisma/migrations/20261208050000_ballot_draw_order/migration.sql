ALTER TABLE "BallotEntry" ADD COLUMN "drawOrder" INTEGER;
CREATE INDEX "BallotEntry_runId_drawOrder_idx" ON "BallotEntry"("runId", "drawOrder");

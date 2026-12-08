CREATE TABLE "BallotRelease" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BallotRelease_runId_fkey" FOREIGN KEY ("runId") REFERENCES "BallotRun"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BallotRelease_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BallotRelease_assetId_startsAt_endsAt_idx" ON "BallotRelease"("assetId", "startsAt", "endsAt");
CREATE INDEX "BallotRelease_runId_idx" ON "BallotRelease"("runId");

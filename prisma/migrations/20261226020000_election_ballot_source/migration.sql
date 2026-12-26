CREATE TYPE "ElectionBallotSource" AS ENUM ('ONLINE', 'PHYSICAL');

ALTER TABLE "ElectionBallot"
ADD COLUMN "source" "ElectionBallotSource" NOT NULL DEFAULT 'ONLINE';

CREATE INDEX "ElectionBallot_electionId_source_idx" ON "ElectionBallot"("electionId", "source");

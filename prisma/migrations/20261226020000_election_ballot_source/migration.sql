CREATE TYPE "ElectionBallotSource" AS ENUM ('ONLINE', 'PHYSICAL');

ALTER TABLE "ElectionBallot"
ADD COLUMN "source" "ElectionBallotSource" NOT NULL DEFAULT 'ONLINE';

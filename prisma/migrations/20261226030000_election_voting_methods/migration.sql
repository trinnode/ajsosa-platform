ALTER TABLE "Election"
  ADD COLUMN "allowOnlineVoting" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "allowPhysicalVoting" BOOLEAN NOT NULL DEFAULT false;

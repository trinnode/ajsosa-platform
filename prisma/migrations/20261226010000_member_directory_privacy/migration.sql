ALTER TABLE "MemberProfile"
  ADD COLUMN "directoryVisible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "directoryEmailVisible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "directoryPhoneVisible" BOOLEAN NOT NULL DEFAULT false;

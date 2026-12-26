CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED');
CREATE TYPE "EventRegistrationStatus" AS ENUM ('CONFIRMED', 'WAITLISTED', 'CANCELLED');

ALTER TABLE "Announcement" ADD COLUMN "media" JSONB;

CREATE TABLE "AssociationEvent" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "summary" TEXT,
  "description" TEXT NOT NULL,
  "audience" "AnnouncementAudience" NOT NULL DEFAULT 'PUBLIC',
  "graduatingSetId" TEXT,
  "status" "EventStatus" NOT NULL DEFAULT 'DRAFT',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3),
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  "venue" TEXT,
  "venueAddress" TEXT,
  "registrationRequired" BOOLEAN NOT NULL DEFAULT true,
  "registrationOpensAt" TIMESTAMP(3),
  "registrationClosesAt" TIMESTAMP(3),
  "capacity" INTEGER,
  "media" JSONB,
  "publishedAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssociationEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventRegistration" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "status" "EventRegistrationStatus" NOT NULL DEFAULT 'CONFIRMED',
  "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cancelledAt" TIMESTAMP(3),
  CONSTRAINT "EventRegistration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssociationEvent_slug_key" ON "AssociationEvent"("slug");
CREATE INDEX "AssociationEvent_status_audience_startsAt_idx" ON "AssociationEvent"("status", "audience", "startsAt");
CREATE INDEX "AssociationEvent_graduatingSetId_startsAt_idx" ON "AssociationEvent"("graduatingSetId", "startsAt");
CREATE UNIQUE INDEX "EventRegistration_eventId_memberId_key" ON "EventRegistration"("eventId", "memberId");
CREATE INDEX "EventRegistration_memberId_status_registeredAt_idx" ON "EventRegistration"("memberId", "status", "registeredAt");
CREATE INDEX "EventRegistration_eventId_status_idx" ON "EventRegistration"("eventId", "status");

ALTER TABLE "AssociationEvent" ADD CONSTRAINT "AssociationEvent_graduatingSetId_fkey"
FOREIGN KEY ("graduatingSetId") REFERENCES "GraduatingSet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EventRegistration" ADD CONSTRAINT "EventRegistration_eventId_fkey"
FOREIGN KEY ("eventId") REFERENCES "AssociationEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventRegistration" ADD CONSTRAINT "EventRegistration_memberId_fkey"
FOREIGN KEY ("memberId") REFERENCES "MemberProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

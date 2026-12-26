CREATE TYPE "RegistrationFieldType" AS ENUM (
  'TEXT',
  'TEXTAREA',
  'EMAIL',
  'PHONE',
  'DATE',
  'NUMBER',
  'SELECT',
  'CHECKBOX'
);

CREATE TABLE "RegistrationField" (
  "id" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "type" "RegistrationFieldType" NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "helpText" TEXT,
  "options" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistrationField_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RegistrationField_key_key" ON "RegistrationField"("key");
CREATE INDEX "RegistrationField_isActive_sortOrder_idx" ON "RegistrationField"("isActive", "sortOrder");

ALTER TABLE "MemberProfile" ADD COLUMN "customFields" JSONB;

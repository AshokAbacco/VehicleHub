-- Selling from the Motor Konnect app: verified phone + ID check (PAN, optional masked Aadhaar).
--
-- Run once on the live database BEFORE deploying this version of the server:
--   npm run db:update:app-sellers          (uses DATABASE_URL from .env)
--
-- Only adds one table; nothing is changed or removed. Safe to run more than once.
CREATE TABLE IF NOT EXISTS "AppSeller" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phoneVerifiedAt" TIMESTAMP(3) NOT NULL,
    "whatsapp" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "idStatus" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "panFile" TEXT,
    "aadhaarFile" TEXT,
    "idRejectReason" TEXT,
    "idSubmittedAt" TIMESTAMP(3),
    "idReviewedAt" TIMESTAMP(3),
    "idReviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppSeller_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AppSeller_userId_key" ON "AppSeller"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "AppSeller_phone_key" ON "AppSeller"("phone");
CREATE INDEX IF NOT EXISTS "AppSeller_idStatus_idx" ON "AppSeller"("idStatus");

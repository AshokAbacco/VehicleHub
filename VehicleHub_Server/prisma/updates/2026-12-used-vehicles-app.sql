-- Used vehicles in the Motor Konnect app + website chat, live-first listings, contact privacy.
--
-- Run once on the live database BEFORE deploying this version of the server:
--   npm run db:update          (uses DATABASE_URL from .env)
--
-- Only adds columns / tables; nothing is changed or removed. Safe to run more than once.

-- Vehicle: verification queue + what the seller chose to hide
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "verificationPending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "hidePhone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "hideLocation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "hideRegistrationNumber" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "Vehicle_verificationPending_idx" ON "Vehicle"("verificationPending");

-- Chat: price offers, one conversation per vehicle + buyer
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "offerPrice" DOUBLE PRECISION;
CREATE INDEX IF NOT EXISTS "Conversation_vehicleId_idx" ON "Conversation"("vehicleId");

-- Chat: blocked users
CREATE TABLE IF NOT EXISTS "UserBlock" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "blockedId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");

-- Phone notifications for the app
CREATE TABLE IF NOT EXISTS "PushDevice" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PushDevice_token_key" ON "PushDevice"("token");
CREATE INDEX IF NOT EXISTS "PushDevice_userId_idx" ON "PushDevice"("userId");

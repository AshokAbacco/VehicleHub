-- 30-day Free Trial and paid plan dates on each account (utils/subscription.js).
--
-- Run once on the live database BEFORE deploying this version of the server:
--   npm run db:update-trial          (uses DATABASE_URL from .env)
--
-- Only adds one type, seven empty columns and an index; nothing is changed or removed.
-- Existing accounts keep empty values, so the trial rules never touch them.
-- Safe to run more than once.
DO $$ BEGIN
  CREATE TYPE "AccountSubscriptionStatus" AS ENUM ('TRIAL_ACTIVE', 'TRIAL_EXPIRED', 'PAID_ACTIVE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "subscriptionPlan" TEXT,
  ADD COLUMN IF NOT EXISTS "subscriptionStatus" "AccountSubscriptionStatus",
  ADD COLUMN IF NOT EXISTS "trialStartedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "trialEndsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paidStartedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paidEndsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "subscriptionPaymentStatus" "PaymentStatus";

CREATE INDEX IF NOT EXISTS "User_subscriptionStatus_idx" ON "User"("subscriptionStatus");

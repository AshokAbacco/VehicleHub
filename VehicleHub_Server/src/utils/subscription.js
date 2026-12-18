// VehicleHub/VehicleHub_Server/src/utils/subscription.js
// ============================================================
// Account plan state — 30-Day Free Trial and paid (Premium) plans.
//
//   User.subscriptionPlan     "FREE_TRIAL" | "PREMIUM" | null
//   User.subscriptionStatus   TRIAL_ACTIVE | TRIAL_EXPIRED | PAID_ACTIVE | null
//   User.trialStartedAt / trialEndsAt, paidStartedAt / paidEndsAt, subscriptionPaymentStatus
//
// Rules
//   - A Free Trial starts when a NEW seller / dealer registration succeeds and lasts exactly
//     30 days (trialEndsAt = trialStartedAt + 30 × 24 h). All dates come from this server's clock,
//     never from the browser.
//   - From trialEndsAt onwards the account is blocked (dashboard + every protected API) until a
//     paid plan is verified. The check runs on every authenticated request (authMiddleware.js),
//     so refreshing, signing out or signing in again changes nothing.
//   - Accounts with no subscriptionStatus (everyone registered before the Free Trial existed,
//     buyers, admins, inspectors) are never blocked or changed here.
//   - PAID_ACTIVE accounts are not blocked. Paid plans are recorded (start / end dates) but their
//     end date is not enforced — the same as for paid accounts before this change.
// ============================================================
import { prisma } from "../config/db.js";

export const FREE_TRIAL_PLAN = "FREE_TRIAL";
export const PAID_PLAN = "PREMIUM";
export const TRIAL_DAYS = 30;
export const TRIAL_REMINDER_DAYS = 5; // banner shows only in the last 5 days
const DAY_MS = 24 * 60 * 60 * 1000;

export const TRIAL_EXPIRED_CODE = "TRIAL_EXPIRED";
export const TRIAL_EXPIRED_MESSAGE =
  "Your 30-day free trial has expired. To continue using VehicleHub, please choose a subscription plan.";

/** Trial dates for a trial that starts now. */
export const trialWindow = (now = new Date()) => ({
  trialStartedAt: now,
  trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS),
});

/** Calendar months later (31 Jan + 1 month -> 28/29 Feb, not 3 Mar). */
export const addMonths = (date, months) => {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + Number(months));
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
};

/** True when this account is on a Free Trial whose 30 days are over. */
export const isTrialExpired = (user, now = new Date()) => {
  if (!user) return false;
  if (user.subscriptionStatus === "TRIAL_EXPIRED") return true;
  if (user.subscriptionStatus !== "TRIAL_ACTIVE") return false;
  // An active trial without an end date can't be checked — treat it as expired rather than unlimited
  if (!user.trialEndsAt) return true;
  return now.getTime() >= new Date(user.trialEndsAt).getTime();
};

/**
 * What the browser needs to show the plan state. Computed on the server so the banner and the
 * block never depend on the device's clock.
 */
export const subscriptionSummary = (user, now = new Date()) => {
  if (!user || !user.subscriptionStatus) {
    return { plan: user?.subscriptionPlan || null, status: null, blocked: false, isTrial: false, serverTime: now.toISOString() };
  }
  const expired = isTrialExpired(user, now);
  const status = expired ? "TRIAL_EXPIRED" : user.subscriptionStatus;
  const isTrial = status === "TRIAL_ACTIVE";
  const msLeft = user.trialEndsAt ? new Date(user.trialEndsAt).getTime() - now.getTime() : 0;
  // Whole days left, rounded up: 30 on the first day … 1 on the last day, 0 once expired
  const daysRemaining = isTrial ? Math.max(0, Math.ceil(msLeft / DAY_MS)) : null;
  return {
    plan: user.subscriptionPlan || null,
    status, // TRIAL_ACTIVE | TRIAL_EXPIRED | PAID_ACTIVE
    statusLabel: { TRIAL_ACTIVE: "Free Trial Active", TRIAL_EXPIRED: "Free Trial Expired", PAID_ACTIVE: "Paid Plan Active" }[status],
    isTrial,
    blocked: expired,
    trialDays: TRIAL_DAYS,
    trialStartedAt: user.trialStartedAt || null,
    trialEndsAt: user.trialEndsAt || null,
    daysRemaining,
    showExpiryReminder: isTrial && daysRemaining > 0 && daysRemaining <= TRIAL_REMINDER_DAYS,
    paidStartedAt: user.paidStartedAt || null,
    paidEndsAt: user.paidEndsAt || null,
    paymentStatus: user.subscriptionPaymentStatus || null,
    serverTime: now.toISOString(),
  };
};

/**
 * Saves TRIAL_EXPIRED once the 30 days are over (only moves TRIAL_ACTIVE -> TRIAL_EXPIRED, so a
 * plan bought in the meantime is never overwritten). Never throws.
 */
export const markTrialExpiredIfDue = async (user, now = new Date()) => {
  if (user?.subscriptionStatus !== "TRIAL_ACTIVE" || !isTrialExpired(user, now)) return user;
  try {
    await prisma.user.updateMany({
      where: { id: user.id, subscriptionStatus: "TRIAL_ACTIVE" },
      data: { subscriptionStatus: "TRIAL_EXPIRED" },
    });
  } catch (err) {
    console.error("Free trial: could not save TRIAL_EXPIRED for", user.id, err?.message);
  }
  return { ...user, subscriptionStatus: "TRIAL_EXPIRED" };
};

/**
 * May this account (or a new visitor, user = null) start a Free Trial?
 * Only brand-new seller / dealer registrations: no earlier trial, no plan bought, no earlier
 * seller application, and a buyer account (admins / inspectors / sellers can't).
 * -> { eligible: boolean, reason?: string }
 */
export const freeTrialEligibility = async (user, db = prisma) => {
  if (!user) return { eligible: true };
  const notNew = { eligible: false, reason: "The free trial is only available for new seller and dealer registrations." };
  if (user.subscriptionStatus || user.trialStartedAt || user.subscriptionPlan) {
    return { eligible: false, reason: "This account has already used its free trial or has a plan. Please choose a paid plan." };
  }
  if (user.role !== "BUYER") return notNew;
  const [profile, payment] = await Promise.all([
    db.sellerProfile.findUnique({ where: { userId: user.id }, select: { id: true } }),
    db.subscriptionPayment.findFirst({ where: { userId: user.id, status: "SUCCESS" }, select: { id: true } }),
  ]);
  if (profile || payment) return notNew;
  return { eligible: true };
};

/**
 * Turns on a verified paid plan for an existing account (inside the caller's transaction).
 * Starts now, or when the current paid period ends if one is still running.
 */
export const paidPlanData = (user, durationMonths, now = new Date()) => {
  const running = user?.subscriptionStatus === "PAID_ACTIVE" && user.paidEndsAt && new Date(user.paidEndsAt) > now;
  const start = running ? new Date(user.paidEndsAt) : now;
  return {
    subscriptionPlan: PAID_PLAN,
    subscriptionStatus: "PAID_ACTIVE",
    paidStartedAt: running && user.paidStartedAt ? user.paidStartedAt : now,
    paidEndsAt: addMonths(start, durationMonths),
    subscriptionPaymentStatus: "SUCCESS",
  };
};
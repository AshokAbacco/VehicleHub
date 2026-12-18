// VehicleHub/VehicleHub/src/utils/subscription.js
// Plan state of the signed-in account (30-Day Free Trial / paid plan).
// The server works everything out (days left, expired…) and sends it as user.subscription with
// GET /api/auth/me, sign-in and registration — the browser's own clock is never used for it.
//   { plan, status: 'TRIAL_ACTIVE'|'TRIAL_EXPIRED'|'PAID_ACTIVE'|null, statusLabel, isTrial, blocked,
//     trialStartedAt, trialEndsAt, daysRemaining, showExpiryReminder, paidStartedAt, paidEndsAt }

export const FREE_TRIAL_PLAN = 'FREE_TRIAL';
export const FREE_TRIAL_DAYS = 30;

export const TRIAL_EXPIRED_MESSAGE =
    'Your 30-day free trial has expired. To continue using VehicleHub, please choose a subscription plan.';

/** Fired when any API call answers 402 TRIAL_EXPIRED -> AuthContext re-reads the account. */
export const TRIAL_EXPIRED_EVENT = 'vehiclehub:trial-expired';

export const getSubscription = (user) => user?.subscription || null;
export const isTrialExpired = (user) => Boolean(getSubscription(user)?.blocked);
export const isTrialActive = (user) => getSubscription(user)?.status === 'TRIAL_ACTIVE';

export const formatPlanDate = (value) => {
    if (!value) return '';
    try {
        return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return '';
    }
};

/** "Your free trial will expire in 3 days. …" (days from the server) */
export const trialReminderText = (days) =>
    `Your free trial will expire in ${days} ${days === 1 ? 'day' : 'days'}. Please upgrade your plan to continue using VehicleHub without interruption.`;

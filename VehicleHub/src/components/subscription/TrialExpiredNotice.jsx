// VehicleHub/VehicleHub/src/components/subscription/TrialExpiredNotice.jsx
// Shown when a 30-day Free Trial has ended: on sign-in and instead of the dashboard.
// The block itself is enforced by the server on every request; this only explains it.
import { Link } from 'react-router-dom';
import { Crown, Clock, LogOut } from 'lucide-react';
import { TRIAL_EXPIRED_MESSAGE, formatPlanDate } from '../../utils/subscription.js';

export const TrialExpiredNotice = ({ subscription, onSignOut, compact = false }) => (
    <div className={`text-center ${compact ? '' : 'rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8'}`} data-testid="trial-expired">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-8 ring-amber-50/60">
            <Clock size={26} />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-amber-600">Free trial expired</p>
        <p className="mx-auto mt-2 max-w-md text-base font-semibold leading-7 text-slate-900">{TRIAL_EXPIRED_MESSAGE}</p>
        {subscription?.trialEndsAt && (
            <p className="mt-2 text-xs text-slate-500">Your trial ended on {formatPlanDate(subscription.trialEndsAt)}. Your account, business details and listings are saved.</p>
        )}
        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3 sm:flex-row">
            <Link
                to="/pricing"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#001f3f] py-3 text-sm font-bold text-white shadow-md shadow-[#001f3f]/20 transition hover:bg-[#002a55]"
            >
                <Crown size={15} /> Choose Plan / Upgrade Plan
            </Link>
            {onSignOut && (
                <button
                    type="button"
                    onClick={onSignOut}
                    className="flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
                >
                    <LogOut size={15} /> Sign out
                </button>
            )}
        </div>
    </div>
);

/** Full page in place of a dashboard while the trial is expired. */
export const TrialExpiredScreen = ({ subscription, onSignOut }) => (
    <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,_#f8fafc_0%,_#eef4ff_100%)] px-4 py-10">
        <div className="w-full max-w-xl">
            <p className="mb-6 text-center text-lg font-extrabold tracking-tight text-[#001f3f]">VehicleHub</p>
            <TrialExpiredNotice subscription={subscription} onSignOut={onSignOut} />
        </div>
    </div>
);
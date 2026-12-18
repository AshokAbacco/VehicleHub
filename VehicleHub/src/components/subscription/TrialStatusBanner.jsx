// VehicleHub/VehicleHub/src/components/subscription/TrialStatusBanner.jsx
// Top of the seller / dealer dashboard during a 30-day Free Trial:
//   - always: "Free Trial Active" with the days left and the end date
//   - last 5 days only (5, 4, 3, 2, 1): the expiry reminder with an Upgrade Plan button
// Days left come from the server (user.subscription), refreshed by AuthContext.
import { Link } from 'react-router-dom';
import { AlertTriangle, Crown, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatPlanDate, getSubscription, trialReminderText } from '../../utils/subscription.js';

export const TrialStatusBanner = () => {
    const { user } = useAuth();
    const sub = getSubscription(user);
    if (!sub?.isTrial) return null;

    const days = Number(sub.daysRemaining) || 0;

    if (sub.showExpiryReminder) {
        return (
            <div
                role="alert"
                data-testid="trial-reminder"
                className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
                <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                        <AlertTriangle size={16} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Free Trial Active · {days} {days === 1 ? 'day' : 'days'} left</p>
                        <p className="mt-0.5 text-sm font-medium text-amber-900">{trialReminderText(days)}</p>
                    </div>
                </div>
                <Link
                    to="/pricing"
                    className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#001f3f] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-[#001f3f]/20 transition hover:bg-[#002a55]"
                >
                    <Crown size={15} /> Upgrade Plan
                </Link>
            </div>
        );
    }

    return (
        <div data-testid="trial-status" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm">
            <span className="flex items-center gap-2 font-semibold text-emerald-800">
                <Sparkles size={15} /> Free Trial Active
                <span className="font-normal text-emerald-700">· {days} {days === 1 ? 'day' : 'days'} left{sub.trialEndsAt ? ` · ends ${formatPlanDate(sub.trialEndsAt)}` : ''}</span>
            </span>
            <Link to="/pricing" className="text-xs font-semibold text-[#001f3f] hover:underline">View plans</Link>
        </div>
    );
};
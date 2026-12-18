// VehicleHub/VehicleHub/src/components/admin/SellerPlanInfo.jsx
// Plan of a seller / dealer on the admin Sellers page (seller.plan from GET /api/admin/sellers):
//   type FREE_TRIAL -> "Trial User", start + expiry date, days left / expired
//   type PAID       -> plan (Premium · area · duration), start + expiry date, amount, payments
//   type NONE       -> registered before plans / no plan bought
import { Sparkles, Crown, MinusCircle, CalendarDays, Receipt } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters.js';

const planDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

const STYLE = {
    TRIAL_ACTIVE: { badge: 'bg-amber-100 text-amber-800', status: 'bg-emerald-100 text-emerald-700', box: 'border-amber-200 bg-amber-50/60' },
    TRIAL_EXPIRED: { badge: 'bg-amber-100 text-amber-800', status: 'bg-red-100 text-red-700', box: 'border-red-200 bg-red-50/60' },
    PAID_ACTIVE: { badge: 'bg-[#001f3f] text-white', status: 'bg-emerald-100 text-emerald-700', box: 'border-sky-200 bg-sky-50/60' },
    PAID_EXPIRED: { badge: 'bg-[#001f3f] text-white', status: 'bg-red-100 text-red-700', box: 'border-red-200 bg-red-50/60' },
    NONE: { badge: 'bg-slate-100 text-slate-500', status: 'bg-slate-100 text-slate-500', box: 'border-slate-200 bg-slate-50' },
};
const styleOf = (plan) => STYLE[plan?.status] || STYLE.NONE;

const daysText = (plan) => {
    if (plan?.daysRemaining == null) return '';
    if (plan.status === 'TRIAL_EXPIRED' || plan.status === 'PAID_EXPIRED') return 'Expired';
    return `${plan.daysRemaining} ${plan.daysRemaining === 1 ? 'day' : 'days'} left`;
};

/** Small pill next to the name: TRIAL USER / PAID PLAN / NO PLAN */
export const PlanBadge = ({ plan }) => {
    const Icon = plan?.type === 'FREE_TRIAL' ? Sparkles : plan?.type === 'PAID' ? Crown : MinusCircle;
    return (
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${styleOf(plan).badge}`}>
            <Icon size={10} /> {plan?.type === 'FREE_TRIAL' ? 'Trial User' : plan?.type === 'PAID' ? 'Paid Plan' : 'No Plan'}
        </span>
    );
};

/** Plan block on each seller card: plan, status, start -> expiry */
export const PlanStrip = ({ plan }) => {
    if (!plan || plan.type === 'NONE') {
        return (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                <MinusCircle size={13} className="shrink-0" /> No plan — registered before plans or never bought one
            </div>
        );
    }
    const st = styleOf(plan);
    return (
        <div className={`mt-3 rounded-xl border px-3 py-2.5 ${st.box}`}>
            <div className="flex items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-1.5 truncate text-xs font-bold text-slate-900">
                    {plan.type === 'FREE_TRIAL' ? <Sparkles size={13} className="shrink-0 text-amber-600" /> : <Crown size={13} className="shrink-0 text-[#001f3f]" />}
                    <span className="truncate">{plan.planName}</span>
                </p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.status}`}>
                    {plan.statusLabel}{daysText(plan) && plan.statusLabel !== 'Trial Expired' && plan.statusLabel !== 'Expired' ? ` · ${daysText(plan)}` : ''}
                </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <div><p className="text-slate-400">Start date</p><p className="font-semibold text-slate-800">{planDate(plan.startedAt)}</p></div>
                <div><p className="text-slate-400">Expiry date</p><p className="font-semibold text-slate-800">{planDate(plan.endsAt)}</p></div>
            </div>
        </div>
    );
};

const Field = ({ label, value, strong }) => (
    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-100">
        <p className="text-[11px] text-slate-400">{label}</p>
        <p className={`mt-0.5 text-sm ${strong ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>{value ?? '—'}</p>
    </div>
);

/** Full plan section in the seller details popup */
export const PlanSection = ({ plan }) => {
    if (!plan) return null;
    const st = styleOf(plan);
    return (
        <div className={`rounded-2xl border p-4 ${st.box}`} data-testid="seller-plan">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <CalendarDays size={15} className="text-[#001f3f]" /> Plan &amp; subscription <PlanBadge plan={plan} />
                </h3>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${st.status}`}>{plan.statusLabel}</span>
            </div>

            {plan.type === 'NONE' ? (
                <p className="text-sm text-slate-500">This account has no plan. It was registered before plans existed or has never bought one.</p>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        <Field label="Plan" value={plan.planName} strong />
                        <Field label="Start date" value={planDate(plan.startedAt)} />
                        <Field label="Expiry date" value={planDate(plan.endsAt)} />
                        <Field label={plan.status?.endsWith('EXPIRED') ? 'Status' : 'Days left'} value={plan.status?.endsWith('EXPIRED') ? 'Expired' : daysText(plan)} />
                        {plan.type === 'PAID' ? (
                            <>
                                <Field label="Last payment" value={plan.amount != null ? `${formatCurrency(plan.amount)} · ${planDate(plan.lastPaidAt)}` : '—'} />
                                <Field label="Total paid" value={formatCurrency(plan.totalPaid || 0)} />
                            </>
                        ) : (
                            <>
                                <Field label="Amount" value="Free (no payment)" />
                                <Field label="Payment status" value="Not required" />
                            </>
                        )}
                    </div>

                    {plan.trial && plan.type === 'PAID' && (
                        <p className="mt-3 rounded-xl bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-100">
                            <Sparkles size={12} className="mr-1 inline text-amber-600" />
                            Upgraded from the 30-day free trial ({planDate(plan.trial.startedAt)} – {planDate(plan.trial.endsAt)})
                        </p>
                    )}

                    {plan.payments?.length > 0 && (
                        <div className="mt-3">
                            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"><Receipt size={13} /> Payment history</p>
                            <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-slate-100">
                                <table className="w-full min-w-[520px] text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-500">
                                        <tr>
                                            <th className="px-3 py-2 font-semibold">Paid on</th>
                                            <th className="px-3 py-2 font-semibold">Plan</th>
                                            <th className="px-3 py-2 font-semibold">Period</th>
                                            <th className="px-3 py-2 font-semibold">Amount</th>
                                            <th className="px-3 py-2 font-semibold">Invoice</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {plan.payments.map((p) => (
                                            <tr key={p.id}>
                                                <td className="px-3 py-2 text-slate-700">{planDate(p.paidAt)}</td>
                                                <td className="px-3 py-2 text-slate-700">{p.location} · {p.duration}</td>
                                                <td className="px-3 py-2 text-slate-700">{planDate(p.startsAt)} – {planDate(p.endsAt)}</td>
                                                <td className="px-3 py-2 font-semibold text-slate-900">{formatCurrency(p.amount)}</td>
                                                <td className="px-3 py-2 text-slate-500">{p.invoiceNumber || p.paymentId || '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
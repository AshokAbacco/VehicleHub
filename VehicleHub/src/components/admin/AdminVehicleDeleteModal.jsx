// VehicleHub/VehicleHub/src/components/admin/AdminVehicleDeleteModal.jsx
// Delete dialog for All Vehicles. Shows what is linked to the vehicle and offers:
//   - Archive             (hidden off the platform, history kept) — when it has linked records
//   - Delete permanently  (vehicle + its inquiries, orders, payments, inspections, reviews, loans)
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Archive, Trash2, Loader2 } from 'lucide-react';
import { useGetAdminVehicleLinksQuery } from '../../services/adminApiSlice.js';

const LINK_LABELS = {
    orders: ['order', 'orders'],
    payments: ['payment', 'payments'],
    inspections: ['inspection', 'inspections'],
    inquiries: ['inquiry', 'inquiries'],
    reviews: ['review', 'reviews'],
    loans: ['loan', 'loans'],
};

export const AdminVehicleDeleteModal = ({ vehicle, busy, onCancel, onArchive, onDeletePermanently }) => {
    const ref = useRef(null);
    const [confirmed, setConfirmed] = useState(false);
    const { data, isLoading, isError } = useGetAdminVehicleLinksQuery(vehicle.id, { refetchOnMountOrArgChange: true });
    const counts = data?.data?.counts || {};
    const total = data?.data?.total || 0;
    const hasLinks = total > 0;
    const isArchived = vehicle.status === 'archived';

    useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
    useEffect(() => {
        const h = (e) => { if (!busy && ref.current && !ref.current.contains(e.target)) onCancel(); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, [onCancel, busy]);

    const linked = Object.entries(LINK_LABELS)
        .filter(([key]) => counts[key] > 0)
        .map(([key, [one, many]]) => `${counts[key]} ${counts[key] === 1 ? one : many}`);

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            <div ref={ref} className="relative w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500"><AlertTriangle size={22} /></div>
                <h3 className="mt-4 text-base font-bold text-slate-900">Delete this vehicle?</h3>

                {isLoading ? (
                    <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-400"><Loader2 size={15} className="animate-spin" /> Checking linked records...</div>
                ) : isError ? (
                    <p className="mt-2 text-sm text-red-600">Couldn't check linked records. Close this and try again.</p>
                ) : !hasLinks ? (
                    <p className="mt-1.5 text-sm text-slate-500">Are you sure you want to delete <span className="font-semibold text-slate-800">"{vehicle.title}"</span>? This can't be undone.</p>
                ) : (
                    <div className="mt-2 space-y-3 text-left">
                        <p className="text-center text-sm text-slate-500"><span className="font-semibold text-slate-800">"{vehicle.title}"</span> has records linked to it:</p>
                        <div className="flex flex-wrap justify-center gap-1.5">
                            {linked.map((item) => <span key={item} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">{item}</span>)}
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                            {!isArchived && <p><span className="font-bold text-slate-800">Archive</span> hides the vehicle from the platform and keeps that history.</p>}
                            <p className={isArchived ? '' : 'mt-1'}><span className="font-bold text-red-600">Delete permanently</span> removes the vehicle and all of the records above, including order and payment history. This can't be undone.</p>
                        </div>
                        <label className="flex cursor-pointer items-start gap-2 text-xs font-medium text-slate-700">
                            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-red-500" />
                            I understand the linked records will be deleted too.
                        </label>
                    </div>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                    <button onClick={onCancel} disabled={busy} className="flex-1 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                    {hasLinks && !isArchived && (
                        <button onClick={onArchive} disabled={busy} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Archive size={14} /> Archive</button>
                    )}
                    <button
                        onClick={onDeletePermanently}
                        disabled={busy || isLoading || isError || (hasLinks && !confirmed)}
                        className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        {hasLinks ? 'Delete permanently' : 'Delete'}
                    </button>
                </div>
            </div>
        </div>
    );
};
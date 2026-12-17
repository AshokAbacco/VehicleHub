// VehicleHub/VehicleHub/src/components/chat/ReportModal.jsx
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-hot-toast';
import { Flag, X } from 'lucide-react';
import { useSendReportMutation } from '../../services/chatApiSlice.js';

const REASONS = {
    vehicle: ['Fake or copied photos', 'Wrong details or price', 'Already sold', 'Asked for advance payment', 'Something else'],
    user: ['Fraud or scam', 'Asked for advance payment', 'Abusive messages', 'Spam', 'Something else'],
};

/** Pass conversationId to report a person, or vehicleId to report a listing. */
export const ReportModal = ({ conversationId, vehicleId, name, onClose }) => {
    const [reason, setReason] = useState('');
    const [details, setDetails] = useState('');
    const [sendReport, { isLoading }] = useSendReportMutation();

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const submit = async (e) => {
        e.preventDefault();
        try {
            const res = await sendReport({ conversationId, vehicleId, reason, details }).unwrap();
            toast.success(res.message || 'Report sent');
            onClose();
        } catch (err) {
            toast.error(err?.data?.message || 'Could not send the report. Please try again.');
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end justify-center sm:items-center sm:p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
            <form onSubmit={submit} role="dialog" aria-label={`Report ${name}`} className="relative w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Flag size={16} className="text-red-600" /> Report</h3>
                        <p className="truncate text-sm text-slate-500">{name}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><X size={17} /></button>
                </div>
                <div className="space-y-2">
                    {REASONS[conversationId ? 'user' : 'vehicle'].map((r) => (
                        <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-sm font-medium transition ${reason === r ? 'border-[#001f3f] bg-[#e6f2ff] text-[#001f3f]' : 'border-slate-200 text-slate-700 hover:border-slate-300'}`}>
                            <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[#001f3f]" /> {r}
                        </label>
                    ))}
                </div>
                <textarea
                    rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Add details (optional)"
                    className="mt-3 w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#001f3f] focus:bg-white focus:outline-none"
                />
                <button type="submit" disabled={!reason || isLoading} className="mt-3 w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
                    {isLoading ? 'Sending...' : 'Send report'}
                </button>
            </form>
        </div>,
        document.body,
    );
};

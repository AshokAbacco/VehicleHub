// VehicleHub/VehicleHub/src/components/admin/SellerIdChecksPage.jsx
// ID check of people selling from the Motor Konnect app (PAN, optional masked Aadhaar).
// Their vehicles can only be approved as "Verified" after this check.
import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { toast } from 'react-hot-toast';
import { Eye, IdCard, Loader2, X, XCircle } from 'lucide-react';
import { useApproveAppSellerMutation, useGetAppSellerQuery, useGetAppSellersQuery, useRejectAppSellerMutation } from '../../services/adminApiSlice.js';

const STATUS = {
    PENDING: ['Waiting for check', 'bg-amber-100 text-amber-700'],
    APPROVED: ['ID approved', 'bg-emerald-100 text-emerald-700'],
    REJECTED: ['ID rejected', 'bg-red-100 text-red-700'],
    NOT_SUBMITTED: ['ID not sent', 'bg-slate-100 text-slate-600'],
};
const FILTERS = [['PENDING', 'To check'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected'], ['NOT_SUBMITTED', 'Not sent'], ['', 'All']];

const StatusTag = ({ status }) => {
    const [label, tone] = STATUS[status] || [status, STATUS.NOT_SUBMITTED[1]];
    return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{label}</span>;
};

const Info = ({ label, value }) => (
    <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="mt-0.5 text-sm font-semibold text-slate-900">{value || '—'}</p>
    </div>
);

const IdPhoto = ({ label, src, sent }) => (
    <div>
        <p className="mb-1.5 text-sm font-semibold text-slate-700">{label}</p>
        {src ? (
            <img src={src} alt={label} className="max-h-96 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain" />
        ) : (
            <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-center text-sm text-slate-500">
                {sent ? 'This photo could not be opened. Reload the page, or check SELLER_ID_SECRET on the server.' : 'Not sent'}
            </div>
        )}
    </div>
);

const ReviewModal = ({ id, onClose }) => {
    // Photos are never kept in the browser after the window is closed
    const { data, isLoading, isError } = useGetAppSellerQuery(id, { refetchOnMountOrArgChange: true });
    const [approve, { isLoading: approving }] = useApproveAppSellerMutation();
    const [reject, { isLoading: rejecting }] = useRejectAppSellerMutation();
    const [reason, setReason] = useState(null); // null = the reject box is closed
    const seller = data?.data;

    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
    }, [onClose]);

    const run = async (action, message) => {
        try {
            await action.unwrap();
            toast.success(message);
            onClose();
        } catch (err) {
            toast.error(err?.data?.message || 'Could not save your decision. Please try again.');
        }
    };
    const canReject = ['PENDING', 'APPROVED'].includes(seller?.idStatus);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
            <div className="absolute inset-0 bg-black/50" onClick={onClose} />
            <div role="dialog" aria-modal="true" aria-label="Seller ID check" className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <h2 className="truncate text-lg font-bold text-slate-900">{seller?.fullName || 'Seller ID check'}</h2>
                    <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto p-5">
                    {isLoading ? (
                        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#001f3f]" /></div>
                    ) : isError || !seller ? (
                        <p className="py-10 text-center text-sm text-red-600">Could not load this seller. Close and try again.</p>
                    ) : (
                        <>
                            <StatusTag status={seller.idStatus} />
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                <Info label="Name to compare" value={seller.fullName} />
                                <Info label="Phone (OTP verified)" value={seller.phone} />
                                <Info label="WhatsApp" value={seller.whatsapp} />
                                <Info label="Location" value={[seller.city, seller.state].filter(Boolean).join(', ')} />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <IdPhoto label="PAN card" src={seller.pan} sent={seller.hasPan} />
                                <IdPhoto label="Aadhaar (optional, masked)" src={seller.aadhaar} sent={seller.hasAadhaar} />
                            </div>
                            <p className="text-sm text-slate-600">Check that the name matches and the photo is clear. Reject an Aadhaar photo that shows more than the last 4 digits.</p>
                            {seller.idRejectReason && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Rejected: {seller.idRejectReason}</p>}
                            {seller.vehicles.length > 0 && (
                                <div>
                                    <p className="mb-1.5 text-sm font-semibold text-slate-700">Vehicles</p>
                                    <ul className="space-y-1 text-sm text-slate-700">
                                        {seller.vehicles.map((v) => <li key={v.id}>{v.title} ({v.status.toLowerCase()})</li>)}
                                    </ul>
                                </div>
                            )}
                            {reason !== null && (
                                <div>
                                    <label htmlFor="id-reason" className="mb-1.5 block text-sm font-semibold text-red-700">Why? The seller will see this.</label>
                                    <textarea id="id-reason" autoFocus rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The PAN photo is blurred"
                                        className="w-full rounded-xl border-2 border-red-200 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-red-400 focus:outline-none" />
                                    {seller.idStatus === 'APPROVED' && <p className="mt-1 text-xs text-slate-600">This seller's verified vehicles go back to Unverified.</p>}
                                </div>
                            )}
                        </>
                    )}
                </div>
                {canReject && (
                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4">
                        {reason === null ? (
                            <button onClick={() => setReason('')} className="rounded-xl border-2 border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50">
                                {seller.idStatus === 'APPROVED' ? 'Take back approval' : 'Reject ID'}
                            </button>
                        ) : (
                            <>
                                <button onClick={() => setReason(null)} className="rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Back</button>
                                <button disabled={!reason.trim() || rejecting} onClick={() => run(reject({ id, reason: reason.trim() }), 'ID rejected. The seller can see why.')}
                                    className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40">Reject ID</button>
                            </>
                        )}
                        {seller.idStatus === 'PENDING' && reason === null && (
                            <button disabled={approving || !seller.pan} onClick={() => run(approve(id), 'ID approved')}
                                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40">Approve ID</button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export const SellerIdChecksPage = () => {
    const [status, setStatus] = useState('PENDING');
    const [openId, setOpenId] = useState(null);
    const { data, isLoading, isError } = useGetAppSellersQuery(status, { pollingInterval: 30000 });
    const sellers = data?.data?.sellers || [];

    return (
        <div className="space-y-6">
            <Helmet><title>Seller ID Checks | Admin</title></Helmet>
            <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Seller ID Checks</h1>
                <p className="text-sm text-slate-600">People selling from the Motor Konnect app. Approve the ID here first, then approve their vehicle to show it as Verified.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {FILTERS.map(([value, label]) => (
                    <button key={label} onClick={() => setStatus(value)} aria-pressed={status === value}
                        className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${status === value ? 'border-[#001f3f] bg-[#001f3f] text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                        {label}
                    </button>
                ))}
            </div>
            {isLoading ? (
                <div className="flex h-48 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#001f3f]" /></div>
            ) : isError ? (
                <div className="flex h-48 flex-col items-center justify-center gap-2 text-red-600"><XCircle size={22} /><p className="text-sm font-medium">Could not load the sellers.</p></div>
            ) : sellers.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center">
                    <IdCard size={30} className="mx-auto text-slate-400" />
                    <p className="mt-3 text-sm text-slate-600">{status === 'PENDING' ? 'No IDs to check.' : 'No sellers here.'}</p>
                </div>
            ) : (
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                    {sellers.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-bold text-slate-900">{s.fullName}</p>
                                <p className="text-sm text-slate-600">{[s.phone, s.city, s.vehicles[0]?.title].filter(Boolean).join(' · ')}</p>
                            </div>
                            <StatusTag status={s.idStatus} />
                            <button onClick={() => setOpenId(s.id)} className="flex items-center gap-2 rounded-xl bg-[#001f3f] px-4 py-2 text-sm font-bold text-white hover:bg-[#002a55]">
                                <Eye size={15} /> {s.idStatus === 'PENDING' ? 'Check ID' : 'View'}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {openId && <ReviewModal id={openId} onClose={() => setOpenId(null)} />}
        </div>
    );
};

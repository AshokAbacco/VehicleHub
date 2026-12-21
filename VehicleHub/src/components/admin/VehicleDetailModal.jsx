import { useEffect, useRef, useState } from 'react';
import { X, Car, User, MapPin, Fuel, Gauge, ShieldCheck, ChevronLeft, ChevronRight, Images, Maximize2, Pencil } from 'lucide-react';

const statusColors = {
    live: 'bg-emerald-100 text-emerald-700',
    pending: 'bg-amber-100 text-amber-700',
    sold: 'bg-violet-100 text-violet-700',
    rejected: 'bg-red-100 text-red-700',
    draft: 'bg-slate-100 text-slate-600',
    archived: 'bg-slate-100 text-slate-500',
};
const Row = ({ icon: Icon, label, value }) => (
    <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f2ff] text-[#001f3f]"><Icon size={14} /></div>
        <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p><p className="truncate text-sm font-semibold text-slate-900">{value || '—'}</p></div>
    </div>
);

// Every uploaded photo of the vehicle (falls back to the thumbnail)
const vehicleImages = (vehicle) => {
    const list = Array.isArray(vehicle?.images) ? vehicle.images.filter(Boolean) : [];
    if (list.length) return list;
    return vehicle?.thumbnail ? [vehicle.thumbnail] : [];
};

const PhotoGallery = ({ images, title, onOpenFull }) => {
    const [active, setActive] = useState(0);
    if (!images.length) {
        return (
            <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400">
                <Images size={22} />
                <p className="text-sm font-medium">No photos uploaded for this vehicle</p>
            </div>
        );
    }
    const go = (dir) => setActive((i) => (i + dir + images.length) % images.length);
    return (
        <div className="space-y-2.5">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                <img src={images[active]} alt={`${title} photo ${active + 1}`} className="h-64 w-full object-contain sm:h-80" />
                <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">{active + 1} / {images.length}</span>
                <button type="button" onClick={() => onOpenFull(active)} title="View full screen" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"><Maximize2 size={14} /></button>
                {images.length > 1 && (
                    <>
                        <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow transition hover:bg-white"><ChevronLeft size={18} /></button>
                        <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow transition hover:bg-white"><ChevronRight size={18} /></button>
                    </>
                )}
            </div>
            {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
                    {images.map((src, idx) => (
                        <button key={`${src}-${idx}`} type="button" onClick={() => setActive(idx)} className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${idx === active ? 'border-[#001f3f]' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                            <img src={src} alt={`Thumbnail ${idx + 1}`} className="h-full w-full object-cover" />
                            {idx === 0 && <span className="absolute bottom-0.5 left-0.5 rounded-full bg-[#001f3f] px-1.5 text-[9px] font-bold text-white">Cover</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

// Full-screen viewer (keyboard: Left / Right / Esc)
const PhotoLightbox = ({ images, start, onClose }) => {
    const [index, setIndex] = useState(start);
    useEffect(() => {
        const h = (e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % images.length);
            if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + images.length) % images.length);
        };
        document.addEventListener('keydown', h);
        return () => document.removeEventListener('keydown', h);
    }, [images.length, onClose]);
    return (
        <div className="fixed inset-0 z-[110] flex flex-col bg-black/95">
            <div className="flex shrink-0 items-center justify-between px-4 py-3 text-white">
                <span className="text-sm font-semibold">{index + 1} / {images.length}</span>
                <button onClick={onClose} className="rounded-full p-2 hover:bg-white/10"><X size={20} /></button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-4">
                <img src={images[index]} alt={`Photo ${index + 1}`} className="max-h-full max-w-full object-contain" />
                {images.length > 1 && (
                    <>
                        <button onClick={() => setIndex((i) => (i - 1 + images.length) % images.length)} className="absolute left-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronLeft size={22} /></button>
                        <button onClick={() => setIndex((i) => (i + 1) % images.length)} className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronRight size={22} /></button>
                    </>
                )}
            </div>
        </div>
    );
};

export const VehicleDetailModal = ({ vehicle, onClose, onEdit }) => {
    const modalRef = useRef(null);
    const images = vehicleImages(vehicle);
    const [fullView, setFullView] = useState(null); // index of the photo open full screen
    const rejectionReason = vehicle?.rejectReason || vehicle?.rejectedReason || vehicle?.reason || vehicle?.adminReason || 'No specific reason was provided by the admin.';

    useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
    useEffect(() => {
        // Clicks inside the full-screen viewer must not close the modal
        const h = (e) => { if (fullView === null && modalRef.current && !modalRef.current.contains(e.target)) onClose(); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, [onClose, fullView]);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            <div ref={modalRef} className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold text-slate-900">{vehicle.title}</h2>
                        <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusColors[vehicle.status]}`}>{vehicle.status}</span>
                    </div>
                    <button onClick={onClose} className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
                    <div>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Images size={15} className="text-[#001f3f]" /> Vehicle Photos <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{images.length}</span></h3>
                        <PhotoGallery images={images} title={vehicle.title} onOpenFull={setFullView} />
                    </div>

                    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white text-3xl shadow-sm">{vehicle.thumb}</span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-slate-900">{vehicle.title}</p>
                            <p className="text-sm text-slate-500">{vehicle.category} · Posted {vehicle.postedOn}</p>
                        </div>
                        <p className="shrink-0 text-xl font-extrabold text-slate-900">₹{(vehicle.price / 100000).toFixed(2)}L</p>
                    </div>

                    <div>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Car size={15} className="text-[#001f3f]" /> Vehicle Details</h3>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                            <Row icon={Fuel} label="Fuel" value={vehicle.fuelType} />
                            <Row icon={Gauge} label="Transmission" value={vehicle.transmission} />
                            <Row icon={Gauge} label="KM Driven" value={`${vehicle.kmDriven} km`} />
                            <Row icon={MapPin} label="Location" value={vehicle.location} />
                        </div>
                        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{vehicle.description}</p>
                    </div>

                    <div>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><User size={15} className="text-[#001f3f]" /> Seller Details</h3>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                            <Row icon={User} label="Seller / Business" value={vehicle.seller} />
                            <Row icon={ShieldCheck} label="Contact Name" value={vehicle.sellerName} />
                            <Row icon={User} label="Email" value={vehicle.sellerEmail?.endsWith('@motorkonnect.invalid') ? 'Motor Konnect app seller' : vehicle.sellerEmail} />
                            <Row icon={User} label="Phone" value={vehicle.sellerPhone} />
                        </div>
                    </div>

                    {vehicle.status === 'sold' && (
                        <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
                            <p className="text-sm font-semibold text-violet-800">Sold on {vehicle.soldOn} to {vehicle.soldTo}</p>
                        </div>
                    )}
                    {vehicle.status === 'rejected' && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                            <p className="text-sm font-semibold text-red-700">Rejection reason</p>
                            <textarea
                                readOnly
                                value={rejectionReason}
                                rows={3}
                                className="mt-2 w-full resize-none rounded-xl border border-red-200 bg-white p-3 text-sm text-red-800 outline-none"
                            />
                        </div>
                    )}
                </div>

                <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 px-5 py-4">
                    {onEdit && (
                        <button onClick={onEdit} className="flex items-center gap-1.5 rounded-xl bg-[#001f3f] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-[#001f3f]/20 hover:bg-[#002a55]"><Pencil size={14} /> Edit Vehicle</button>
                    )}
                    <button onClick={onClose} className="rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
                </div>
            </div>
            {fullView !== null && <PhotoLightbox images={images} start={fullView} onClose={() => setFullView(null)} />}
        </div>
    );
};
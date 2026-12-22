// VehicleHub/VehicleHub/src/components/vehicle/VehicleGallery.jsx
// Vehicle photo gallery for the public vehicle page (Spinny-style):
//   - large photo on a light stage; photos that don't fill the frame get a soft blurred copy behind them (no black bars)
//   - square arrow buttons on the edges, photo counter, share + save buttons
//   - strip of large thumbnails below with scroll arrows; the selected one is outlined and kept in view
//   - click the photo (or "View all photos") for a full-screen viewer: arrows, keyboard, swipe, thumbnails
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Share2, Heart, Images, X, Expand } from 'lucide-react';

const SWIPE_PX = 40;
const FADE_KEYFRAMES = '@keyframes vgFadeIn{from{opacity:0}to{opacity:1}}';

// Swipe left / right on touch screens
const useSwipe = (onPrev, onNext) => {
    const startX = useRef(null);
    return {
        onTouchStart: (e) => { startX.current = e.touches[0].clientX; },
        onTouchEnd: (e) => {
            if (startX.current === null) return;
            const dx = e.changedTouches[0].clientX - startX.current;
            if (Math.abs(dx) > SWIPE_PX) (dx < 0 ? onNext : onPrev)();
            startX.current = null;
        },
    };
};

// Square arrow on the photo's edge (Spinny style)
const EdgeArrow = ({ side, onClick, label, className = '' }) => (
    <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        aria-label={label}
        className={`absolute top-1/2 z-10 flex h-11 w-9 -translate-y-1/2 items-center justify-center bg-slate-900/55 text-white transition hover:bg-slate-900/80 sm:h-12 sm:w-10 ${side === 'left' ? 'left-0 rounded-r-lg' : 'right-0 rounded-l-lg'} ${className}`}
    >
        {side === 'left' ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
    </button>
);

// Thumbnail strip with scroll arrows; keeps the active thumbnail in view
const ThumbStrip = ({ images, active, onSelect, dark = false, size = 'md' }) => {
    const stripRef = useRef(null);
    const [canScroll, setCanScroll] = useState({ left: false, right: false });

    const measure = useCallback(() => {
        const el = stripRef.current;
        if (!el) return;
        setCanScroll({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    }, []);

    useEffect(() => {
        const el = stripRef.current;
        if (!el) return undefined;
        const frame = requestAnimationFrame(measure);
        el.addEventListener('scroll', measure, { passive: true });
        window.addEventListener('resize', measure);
        return () => {
            cancelAnimationFrame(frame);
            el.removeEventListener('scroll', measure);
            window.removeEventListener('resize', measure);
        };
    }, [measure, images.length]);

    // Bring the selected thumbnail into view
    useEffect(() => {
        const el = stripRef.current?.children?.[active];
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }, [active]);

    const scrollBy = (dir) => {
        const el = stripRef.current;
        if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
    };

    const tile = size === 'sm' ? 'h-14 w-20 sm:h-16 sm:w-24' : 'h-16 w-24 sm:h-[88px] sm:w-[132px] lg:h-[96px] lg:w-[148px]';
    const arrow = dark ? 'bg-black/70 text-white hover:bg-black' : 'bg-slate-900/60 text-white hover:bg-slate-900/85';

    return (
        <div className="relative">
            <div ref={stripRef} className="flex gap-2 overflow-x-auto scroll-smooth p-1 sm:gap-3 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
                {images.map((src, idx) => (
                    <button
                        key={`${src}-${idx}`}
                        type="button"
                        onClick={() => onSelect(idx)}
                        aria-label={`Show photo ${idx + 1}`}
                        aria-current={idx === active}
                        className={`relative shrink-0 overflow-hidden rounded-lg transition ${tile} ${idx === active
                            ? dark ? 'ring-2 ring-white' : 'ring-2 ring-[#001f3f] ring-offset-2 ring-offset-slate-50'
                            : dark ? 'opacity-50 hover:opacity-90' : 'opacity-90 hover:opacity-100'}`}
                    >
                        <img src={src} alt="" loading="lazy" className={`h-full w-full object-cover ${dark ? '' : 'bg-slate-100'}`} />
                    </button>
                ))}
            </div>
            {canScroll.left && (
                <button type="button" onClick={() => scrollBy(-1)} aria-label="Scroll photos left" className={`absolute left-0 top-1/2 flex h-9 w-7 -translate-y-1/2 items-center justify-center rounded-r-md ${arrow}`}>
                    <ChevronLeft size={18} />
                </button>
            )}
            {canScroll.right && (
                <button type="button" onClick={() => scrollBy(1)} aria-label="Scroll photos right" className={`absolute right-0 top-1/2 flex h-9 w-7 -translate-y-1/2 items-center justify-center rounded-l-md ${arrow}`}>
                    <ChevronRight size={18} />
                </button>
            )}
        </div>
    );
};

// Full-screen viewer
const PhotoViewer = ({ images, title, index, onIndex, onClose }) => {
    const count = images.length;
    const prev = useCallback(() => onIndex((index - 1 + count) % count), [index, count, onIndex]);
    const next = useCallback(() => onIndex((index + 1) % count), [index, count, onIndex]);
    const swipe = useSwipe(prev, next);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowLeft') prev();
            if (e.key === 'ArrowRight') next();
        };
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
        };
    }, [prev, next, onClose]);

    return createPortal(
        <div className="fixed inset-0 z-[200] flex flex-col bg-slate-950" role="dialog" aria-modal="true" aria-label={`${title} photos`}>
            <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-white sm:px-6">
                <p className="min-w-0 truncate text-sm font-semibold">{title}</p>
                <div className="flex items-center gap-3">
                    <span className="text-sm text-white/70">{index + 1} / {count}</span>
                    <button type="button" onClick={onClose} aria-label="Close photos" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20">
                        <X size={20} />
                    </button>
                </div>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16" {...swipe}>
                <img key={images[index]} src={images[index]} alt={`${title} photo ${index + 1}`} className="max-h-full max-w-full animate-[vgFadeIn_200ms_ease-out] object-contain" />
                {count > 1 && (
                    <>
                        <button type="button" onClick={prev} aria-label="Previous photo" className="absolute left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25 sm:flex">
                            <ChevronLeft size={26} />
                        </button>
                        <button type="button" onClick={next} aria-label="Next photo" className="absolute right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25 sm:flex">
                            <ChevronRight size={26} />
                        </button>
                    </>
                )}
            </div>

            {count > 1 && (
                <div className="mx-auto w-full max-w-5xl shrink-0 px-4 py-3 sm:py-4">
                    <ThumbStrip images={images} active={index} onSelect={onIndex} dark size="sm" />
                </div>
            )}
        </div>,
        document.body,
    );
};

export const VehicleGallery = ({ images, title, saved, onToggleSave, onShare }) => {
    const list = images?.length ? images : ['/placeholder-vehicle.png'];
    const count = list.length;
    const [active, setActive] = useState(0);
    const [viewerOpen, setViewerOpen] = useState(false);
    const current = Math.min(active, count - 1);

    const prev = useCallback(() => setActive((i) => (i - 1 + count) % count), [count]);
    const next = useCallback(() => setActive((i) => (i + 1) % count), [count]);
    const swipe = useSwipe(prev, next);

    return (
        <div className="space-y-3">
            <style>{FADE_KEYFRAMES}</style>
            {/* Main photo */}
            <div
                className="group relative aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-slate-100 sm:aspect-[16/10] lg:aspect-[16/9]"
                onClick={() => setViewerOpen(true)}
                {...swipe}
            >
                {/* Blurred copy fills the frame behind photos that don't match its shape */}
                <img src={list[current]} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
                <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-transparent to-slate-900/10" />
                <img
                    key={list[current]}
                    src={list[current]}
                    alt={`${title} photo ${current + 1}`}
                    className="relative h-full w-full animate-[vgFadeIn_250ms_ease-out] object-contain"
                />

                {/* Share + save */}
                <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onShare?.(); }}
                        aria-label="Share"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-sm transition hover:bg-white hover:text-[#001f3f]"
                    >
                        <Share2 size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onToggleSave?.(); }}
                        aria-label={saved ? 'Remove from wishlist' : 'Save vehicle'}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-sm transition hover:bg-white"
                    >
                        <Heart size={16} fill={saved ? 'currentColor' : 'none'} className={saved ? 'text-red-500' : ''} />
                    </button>
                </div>

                {count > 1 && (
                    <>
                        <EdgeArrow side="left" onClick={prev} label="Previous photo" />
                        <EdgeArrow side="right" onClick={next} label="Next photo" />
                    </>
                )}

                {/* View all photos */}
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setViewerOpen(true); }}
                    className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-slate-900/90 sm:text-sm"
                >
                    <Expand size={15} /> <span className="sm:hidden">View all photos</span><span className="hidden sm:inline">Click to view all photos</span>
                </button>

                <span className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 rounded-md bg-slate-900/70 px-2.5 py-1 text-xs font-semibold text-white">
                    <Images size={13} /> {current + 1} / {count}
                </span>
            </div>

            {/* Thumbnails */}
            {count > 1 && <ThumbStrip images={list} active={current} onSelect={setActive} />}

            {viewerOpen && (
                <PhotoViewer images={list} title={title} index={current} onIndex={setActive} onClose={() => setViewerOpen(false)} />
            )}
        </div>
    );
};
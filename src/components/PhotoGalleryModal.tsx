import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X, ZoomIn } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GarmentArtSpec } from '../types/marketplace';
import { GarmentStudioSvg } from './ProductMedia';

export interface PhotoGalleryModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  photos: string[];
  garmentArt: GarmentArtSpec;
  initialIndex?: number;
  initialZoomMode?: 'full' | 'closeup';
}

export function PhotoGalleryModal({
  open,
  onClose,
  title,
  photos,
  garmentArt,
  initialIndex = 0,
  initialZoomMode = 'full',
}: PhotoGalleryModalProps) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [zoomMode, setZoomMode] = useState<'full' | 'closeup'>(initialZoomMode);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [loadedSrcs, setLoadedSrcs] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1)));
    setZoomMode(initialZoomMode);
    setOrigin({ x: 50, y: 50 });
  }, [open, initialIndex, initialZoomMode, photos.length]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus();
    };
  }, [open, onClose, photos.length]);

  const currentPhoto = photos[activeIndex];
  const hasMultiplePhotos = photos.length > 1;
  const isLoaded = !currentPhoto || Boolean(loadedSrcs[currentPhoto]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomMode !== 'closeup') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="gallery-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo gallery for ${title}`}
        >
          <motion.div
            ref={dialogRef}
            key="gallery-modal-panel"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-brand-surface border border-brand-border rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
          >
            {/* Modal Header: Mode Switcher + Photo Counter + Close */}
            <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-brand-border flex flex-wrap items-center justify-between gap-2 bg-brand-surface">
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold text-sm text-brand-ink truncate">{title}</p>
                <p className="text-[11px] text-brand-muted tabular-nums">
                  {photos.length > 0
                    ? `Photo ${activeIndex + 1} of ${photos.length}`
                    : 'Studio garment preview'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-brand-border bg-brand-cream p-0.5">
                  <button
                    type="button"
                    aria-pressed={zoomMode === 'full'}
                    onClick={() => setZoomMode('full')}
                    className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      zoomMode === 'full'
                        ? 'bg-brand-green text-white'
                        : 'text-brand-ink hover:text-brand-green'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                    Full view
                  </button>
                  <button
                    type="button"
                    aria-pressed={zoomMode === 'closeup'}
                    onClick={() => setZoomMode('closeup')}
                    className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      zoomMode === 'closeup'
                        ? 'bg-brand-green text-white'
                        : 'text-brand-ink hover:text-brand-green'
                    }`}
                  >
                    <ZoomIn className="w-3 h-3" aria-hidden="true" />
                    Close-up
                  </button>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close photo gallery"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-brand-border text-brand-ink hover:bg-brand-cream cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div
              onPointerMove={handlePointerMove}
              onClick={() => setZoomMode((m) => (m === 'full' ? 'closeup' : 'full'))}
              className={`relative bg-brand-stone flex-1 min-h-[260px] sm:min-h-[420px] max-h-[68vh] overflow-hidden flex items-center justify-center ${
                zoomMode === 'closeup' ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            >
              {currentPhoto ? (
                <>
                  {!isLoaded && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-brand-stone animate-pulse"
                    />
                  )}
                  <img
                    key={currentPhoto}
                    src={currentPhoto}
                    alt={`${title} — photo ${activeIndex + 1}`}
                    loading="eager"
                    decoding="async"
                    onLoad={() =>
                      setLoadedSrcs((prev) => ({ ...prev, [currentPhoto]: true }))
                    }
                    className={`max-w-full max-h-[68vh] w-full h-full object-contain transition-transform duration-200 select-none ${
                      zoomMode === 'closeup' ? 'scale-[1.85]' : 'scale-100'
                    }`}
                    style={
                      zoomMode === 'closeup'
                        ? { transformOrigin: `${origin.x}% ${origin.y}%` }
                        : undefined
                    }
                  />
                </>
              ) : (
                <div className="w-full h-[360px] max-w-md mx-auto">
                  <GarmentStudioSvg
                    garmentArt={garmentArt}
                    cropMode={zoomMode === 'closeup' ? 'detail' : 'full'}
                  />
                </div>
              )}

              {hasMultiplePhotos && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
                    }}
                    aria-label="Previous photo"
                    className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-brand-surface/95 border border-brand-border text-brand-ink hover:border-brand-green flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveIndex((prev) => (prev + 1) % photos.length);
                    }}
                    aria-label="Next photo"
                    className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-brand-surface/95 border border-brand-border text-brand-ink hover:border-brand-green flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-brand-ink/80 text-white text-[11px] font-medium whitespace-nowrap">
                {zoomMode === 'closeup'
                  ? 'Tap or click to reset view'
                  : 'Tap or click image for close-up'}
              </span>
            </div>

            {/* Compact Thumbnail Strip */}
            {hasMultiplePhotos && (
              <div className="px-4 py-3 border-t border-brand-border bg-brand-cream flex items-center gap-2 overflow-x-auto no-scrollbar">
                {photos.map((src, idx) => (
                  <button
                    key={`${src.slice(0, 40)}-${idx}`}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    aria-pressed={activeIndex === idx}
                    className={`w-14 h-14 rounded-lg overflow-hidden border shrink-0 bg-brand-stone cursor-pointer transition-all ${
                      activeIndex === idx
                        ? 'border-brand-green ring-2 ring-brand-green/40'
                        : 'border-brand-border opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`${title} thumbnail ${idx + 1}`}
                      loading="eager"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default PhotoGalleryModal;

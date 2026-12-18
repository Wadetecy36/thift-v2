import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Handshake, Lock, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi } from '../lib/format';
import { parseGhsToPesewas } from '../lib/inventoryMath';
import { Link } from '../lib/router';
import { ProductMedia } from './ProductMedia';

export function OfferModal() {
  const {
    offerModalProductId,
    closeOfferModal,
    getProductById,
    getSellerById,
    getBuyerOfferForProduct,
    createOffer,
    catalogSource,
  } = useMarketplace();
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();

  const product = offerModalProductId ? getProductById(offerModalProductId) : undefined;
  const seller = product ? getSellerById(product.sellerId) : undefined;
  const existingOffer = product ? getBuyerOfferForProduct(product.id) : undefined;

  const [proposedPrice, setProposedPrice] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (product) {
      const suggested = Math.max(10, Math.round(product.price * 0.85));
      setProposedPrice(String(suggested));
      setMessage('');
      setError('');
      setIsSubmitting(false);
    }
  }, [product]);

  useEffect(() => {
    if (!offerModalProductId) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOfferModal();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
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
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus();
    };
  }, [offerModalProductId, closeOfferModal]);

  const numericPrice = product ? Number(proposedPrice) : 0;
  const parsedPesewas = parseGhsToPesewas(proposedPrice);
  const isValidPositive =
    Boolean(product) &&
    Number.isFinite(numericPrice) &&
    numericPrice > 0 &&
    (catalogSource !== 'supabase' || (parsedPesewas !== null && parsedPesewas > 0));
  const isSignificantlyBelow = Boolean(product) && isValidPositive && numericPrice < (product?.price ?? 0) * 0.6;
  const hasActiveNegotiation =
    existingOffer &&
    !existingOffer.consumedByOrderRef &&
    (existingOffer.status === 'Pending' ||
      existingOffer.status === 'Countered' ||
      existingOffer.status === 'Accepted');
  const requiresSignIn = catalogSource === 'supabase' && !authLoading && !firebaseUser;
  const isOwnListing = Boolean(firebaseUser && product && product.sellerId === firebaseUser.uid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || isSubmitting) return;
    if (!isValidPositive) {
      setError('Please enter a valid offer amount greater than GH₵ 0.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const created = await createOffer(product.id, numericPrice, message);
      if (created) {
        closeOfferModal();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {offerModalProductId && product && (
        <motion.div
          key="offer-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={closeOfferModal}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="offer-modal-title"
        >
          <motion.div
            ref={dialogRef}
            key="offer-modal-card"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-brand-border shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Handshake className="w-5 h-5 text-brand-green" aria-hidden="true" />
                <h2 id="offer-modal-title" className="font-display font-bold text-lg text-brand-ink">
                  Make an Offer
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeOfferModal}
                aria-label="Close offer modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
              {/* Product Summary */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-brand-cream border border-brand-border">
                <div className="w-16 aspect-[4/3] rounded-lg overflow-hidden bg-brand-stone shrink-0 border border-brand-border">
                  <ProductMedia
                    imageUrl={product.imageUrl}
                    garmentArt={product.garmentArt}
                    title={product.title}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold text-sm text-brand-ink truncate">
                    {product.title}
                  </p>
                  <p className="text-xs text-brand-muted mt-0.5">
                    {product.condition} · Size {product.size} · {seller?.shopName || product.location}
                  </p>
                  <p className="text-xs font-semibold text-brand-ink mt-1 tabular-nums">
                    Asking price: {formatCedi(product.price)}
                  </p>
                </div>
              </div>

              {requiresSignIn ? (
                <div className="rounded-xl bg-brand-cream border border-brand-border p-4 space-y-3 text-sm">
                  <p className="font-semibold text-brand-ink">
                    Sign in to send an offer
                  </p>
                  <p className="text-xs text-brand-muted">
                    Offers and agreed prices are tied to your THRIFTED account so the seller can reply and you can check out at your agreed price.
                  </p>
                  <Link
                    to={`/login?next=${encodeURIComponent(`/product/${product.id}`)}`}
                    onClick={closeOfferModal}
                    className="min-h-[44px] inline-flex items-center justify-center w-full py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold"
                  >
                    Sign in to make an offer
                  </Link>
                </div>
              ) : isOwnListing ? (
                <div className="rounded-xl bg-brand-cream border border-brand-border p-4 space-y-2.5 text-sm">
                  <p className="font-semibold text-brand-ink">
                    This is your own listing
                  </p>
                  <p className="text-xs text-brand-muted">
                    You can review incoming buyer offers on this item from your Seller Dashboard.
                  </p>
                  <Link
                    to="/seller/dashboard"
                    onClick={closeOfferModal}
                    className="min-h-[44px] inline-flex items-center justify-center w-full py-2.5 rounded-lg bg-brand-green text-white text-xs font-semibold"
                  >
                    Open Seller Dashboard
                  </Link>
                </div>
              ) : hasActiveNegotiation ? (
                <div className="rounded-xl bg-brand-green-soft p-4 space-y-2.5 text-sm">
                  <p className="font-semibold text-brand-green-dark">
                    You already have an active negotiation on this item ({existingOffer.status}).
                  </p>
                  <p className="text-xs text-brand-ink tabular-nums">
                    Current proposed price: {formatCedi(existingOffer.agreedPrice ?? existingOffer.currentProposedPrice)}
                  </p>
                  <Link
                    to="/offers"
                    onClick={closeOfferModal}
                    className="min-h-[44px] inline-flex items-center justify-center w-full py-2.5 rounded-lg bg-brand-green text-white text-xs font-semibold"
                  >
                    Manage negotiation in Offers
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="offer-amount" className="block text-xs font-semibold text-brand-ink mb-1">
                      Your proposed price (GH₵) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand-muted">
                        GH₵
                      </span>
                      <input
                        id="offer-amount"
                        type="number"
                        min={catalogSource === 'supabase' ? '0.01' : '1'}
                        step={catalogSource === 'supabase' ? '0.01' : '1'}
                        value={proposedPrice}
                        onChange={(e) => setProposedPrice(e.target.value)}
                        aria-invalid={Boolean(error)}
                        className="w-full min-h-[44px] pl-12 pr-3 py-2.5 rounded-lg border border-brand-border bg-brand-cream text-base font-bold text-brand-ink tabular-nums"
                      />
                    </div>
                    {error && (
                      <p role="alert" className="text-xs text-brand-danger mt-1">
                        {error}
                      </p>
                    )}
                  </div>

                  {/* Low-offer warning (still allows submission) */}
                  {isSignificantlyBelow && (
                    <div className="rounded-lg bg-brand-orange/10 border border-brand-orange/40 p-3 flex items-start gap-2 text-xs text-brand-ink">
                      <AlertTriangle className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" aria-hidden="true" />
                      <p>
                        This offer is more than 40% below the seller’s asking price ({formatCedi(product.price)}). You can still send it, though the seller may send a counteroffer.
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="offer-message" className="block text-xs font-semibold text-brand-ink mb-1">
                      Message to seller (optional)
                    </label>
                    <textarea
                      id="offer-message"
                      rows={2}
                      maxLength={500}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="e.g. Can I pick this up in Madina today if we agree on this price?"
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-base sm:text-sm text-brand-ink"
                    />
                  </div>

                  <div className="text-[11px] text-brand-muted flex items-start gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-brand-green shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {catalogSource === 'supabase'
                        ? 'Private negotiation between you and the seller. Offers and agreed prices are saved to your THRIFTED account for COD checkout.'
                        : 'Private negotiation between you and the seller. This prototype stores offers locally in your browser and does not message real external users.'}
                    </span>
                  </div>

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={closeOfferModal}
                      disabled={isSubmitting}
                      className="flex-1 min-h-[44px] py-2.5 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink hover:bg-brand-cream cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || (catalogSource === 'supabase' && authLoading)}
                      className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white type-btn transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? 'Sending…' : 'Send Offer'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

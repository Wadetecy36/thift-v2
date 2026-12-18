import { useState } from 'react';
import { ArrowRight, Check, Clock, Handshake, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { getOfferTurnDescriptor } from '../lib/marketplaceRules';
import { Link, useRouter } from '../lib/router';
import { ProductMedia } from '../components/ProductMedia';

export function OffersPage() {
  const {
    offers,
    offersLoading,
    offersError,
    refreshOffers,
    catalogSource,
    currentBuyerId,
    getProductById,
    getSellerById,
    buyerAcceptCounterOffer,
    buyerCounterOffer,
    buyerRejectOrWithdrawOffer,
    addOfferToCart,
    openOfferModal,
    isProductReservedForAnotherBuyer,
    pendingSellerOffersCount,
  } = useMarketplace();
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const { navigate } = useRouter();

  const [counterDrafts, setCounterDrafts] = useState<Record<string, { amount: string; message: string }>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  if (catalogSource === 'supabase' && authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-sm font-medium text-brand-muted">Loading your offers…</p>
      </div>
    );
  }

  if (catalogSource === 'supabase' && !firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center mx-auto">
          <Handshake className="w-6 h-6" />
        </div>
        <h1 className="font-display font-bold text-2xl text-brand-ink">My Offers &amp; Negotiations</h1>
        <p className="text-sm text-brand-muted">
          Sign in to view your offers, reply to seller counteroffers, and check out at your agreed prices.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            to="/login?next=%2Foffers"
            className="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            Sign in to view offers
          </Link>
          <Link
            to="/shop"
            className="inline-flex items-center px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Browse listings
          </Link>
        </div>
      </div>
    );
  }

  const buyerOffers = offers
    .filter((o) => o.buyerId === currentBuyerId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const runOfferAction = async (offerId: string, action: () => Promise<boolean>) => {
    if (busyOfferId) return false;
    setBusyOfferId(offerId);
    try {
      return await action();
    } finally {
      setBusyOfferId((prev) => (prev === offerId ? null : prev));
    }
  };

  const handleCheckoutAgreed = (offerId: string) => {
    const ok = addOfferToCart(offerId);
    if (ok) {
      navigate('/checkout');
    }
  };

  const handleCounterSubmit = async (offerId: string) => {
    const draft = counterDrafts[offerId];
    const amt = Number(draft?.amount || 0);
    const ok = await runOfferAction(offerId, () =>
      buyerCounterOffer(offerId, amt, draft?.message)
    );
    if (ok) {
      setOpenCounterId(null);
    }
  };

  const statusTone = (status: string) => {
    switch (status) {
      case 'Accepted':
        return 'bg-brand-green-soft text-brand-green-dark';
      case 'Countered':
        return 'bg-brand-orange/15 text-brand-ink';
      case 'Pending':
        return 'bg-brand-stone text-brand-ink';
      default:
        return 'bg-brand-stone text-brand-muted';
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-border">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">My Offers &amp; Negotiations</h1>
          <p className="text-sm text-brand-muted mt-1">
            {catalogSource === 'supabase'
              ? 'Private buyer-to-seller price negotiations saved to your THRIFTED account.'
              : 'Private buyer-to-seller price negotiations stored locally in your browser.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {catalogSource === 'supabase' && (
            <button
              type="button"
              onClick={() => void refreshOffers()}
              disabled={offersLoading}
              aria-label="Refresh offers"
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-brand-green ${offersLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Sync
            </button>
          )}
          <Link
            to="/seller/dashboard"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green whitespace-nowrap"
          >
            Switch to Seller Incoming Offers
            {pendingSellerOffersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-brand-green text-white tabular-nums">
                {pendingSellerOffersCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {catalogSource === 'supabase' && offersError && (
        <div className="rounded-xl border border-brand-danger/30 bg-brand-danger/5 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-brand-danger">
          <span>{offersError}</span>
          <button
            type="button"
            onClick={() => void refreshOffers()}
            className="px-3 py-1.5 rounded-lg border border-brand-danger/40 font-semibold hover:bg-brand-danger/10 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {catalogSource === 'supabase' && offersLoading && buyerOffers.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center text-sm text-brand-muted">
          Loading your negotiations…
        </div>
      ) : buyerOffers.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center mx-auto">
            <Handshake className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-lg text-brand-ink">No active offers yet</h2>
          <p className="text-sm text-brand-muted max-w-md mx-auto">
            Click “Make an Offer” on any negotiable listing to propose your price directly to the seller.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold"
          >
            Browse listings
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {buyerOffers.map((offer) => {
            const product = getProductById(offer.productId);
            const seller = getSellerById(offer.sellerId);
            const isOutOfStock = !product || product.stock <= 0 || product.active === false;
            const reservedOther = product ? isProductReservedForAnotherBuyer(product.id) : false;
            const turn = getOfferTurnDescriptor(offer);
            const awaitingBuyer = offer.status === 'Countered' && turn.buyerCanAct;
            const isBusy = busyOfferId === offer.id;
            const canReOffer =
              (offer.status === 'Rejected' || offer.status === 'Withdrawn' || offer.status === 'Expired') &&
              Boolean(product) &&
              product!.negotiable &&
              !isOutOfStock &&
              !reservedOther;

            return (
              <article
                key={offer.id}
                className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {product && (
                      <Link
                        to={`/product/${product.id}`}
                        className="w-20 aspect-[4/3] rounded-lg overflow-hidden bg-brand-stone border border-brand-border shrink-0"
                      >
                        <ProductMedia
                          imageUrl={product.imageUrl}
                          garmentArt={product.garmentArt}
                          title={product.title}
                        />
                      </Link>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${statusTone(offer.status)}`}>
                          {offer.status}
                        </span>
                        {turn.buyerCanAct && turn.isOpen && (
                          <span className="px-2 py-0.5 rounded bg-brand-green-soft text-brand-green-dark text-[11px] font-bold">
                            Your turn to act
                          </span>
                        )}
                        {offer.optimistic && (
                          <span className="text-[11px] font-semibold text-brand-muted">
                            Saving…
                          </span>
                        )}
                        <span className="text-xs text-brand-muted">
                          Updated {formatRelativeDate(offer.updatedAt)}
                        </span>
                      </div>

                      <Link
                        to={product ? `/product/${product.id}` : '/'}
                        className="font-display font-bold text-base text-brand-ink hover:text-brand-green block truncate"
                      >
                        {product?.title || offer.productTitle || 'Listing unavailable'}
                      </Link>

                      <p className="text-xs text-brand-muted">
                        Seller: {seller?.shopName || 'Seller'}
                        {seller?.location ? ` (${seller.location})` : ''} · Asking:{' '}
                        <span className="line-through tabular-nums">{formatCedi(offer.askingPrice)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-xs text-brand-muted">
                      {offer.status === 'Accepted' ? 'Agreed price' : 'Proposed price'}
                    </p>
                    <p className="font-display font-extrabold text-xl text-brand-ink tabular-nums">
                      {formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)}
                    </p>
                  </div>
                </div>

                {/* Action Bar */}
                {awaitingBuyer && !isOutOfStock && (
                  <div className="bg-brand-cream border border-brand-border rounded-xl p-3.5 space-y-3">
                    <p className="text-xs font-semibold text-brand-ink">
                      Seller sent a counteroffer of {formatCedi(offer.currentProposedPrice)}.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runOfferAction(offer.id, () => buyerAcceptCounterOffer(offer.id))}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Accept {formatCedi(offer.currentProposedPrice)}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-expanded={openCounterId === offer.id}
                        onClick={() => {
                          setOpenCounterId(openCounterId === offer.id ? null : offer.id);
                          setCounterDrafts((prev) => ({
                            ...prev,
                            [offer.id]: prev[offer.id] || {
                              amount: String(Math.max(1, offer.currentProposedPrice - 15)),
                              message: '',
                            },
                          }));
                        }}
                        className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green cursor-pointer disabled:opacity-50"
                      >
                        Send counteroffer
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runOfferAction(offer.id, () => buyerRejectOrWithdrawOffer(offer.id, 'reject'))
                        }
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-brand-muted hover:text-brand-orange cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </div>

                    {openCounterId === offer.id && (
                      <div className="pt-2 border-t border-brand-border flex flex-col sm:flex-row gap-2">
                        <input
                          type="number"
                          min={catalogSource === 'supabase' ? '0.01' : '1'}
                          step={catalogSource === 'supabase' ? '0.01' : '1'}
                          value={counterDrafts[offer.id]?.amount || ''}
                          onChange={(e) =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [offer.id]: { ...prev[offer.id], amount: e.target.value },
                            }))
                          }
                          placeholder="Your price (GH₵)"
                          aria-label="Your counteroffer price in GH₵"
                          className="sm:w-36 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-base sm:text-sm tabular-nums"
                        />
                        <input
                          type="text"
                          maxLength={500}
                          value={counterDrafts[offer.id]?.message || ''}
                          onChange={(e) =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [offer.id]: { ...prev[offer.id], message: e.target.value },
                            }))
                          }
                          placeholder="Optional note to seller..."
                          aria-label="Optional note to seller"
                          className="flex-1 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-base sm:text-sm"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCounterSubmit(offer.id)}
                          className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? 'Sending…' : 'Send'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {offer.status === 'Pending' && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-brand-muted">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {turn.buyerLabel}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runOfferAction(offer.id, () => buyerRejectOrWithdrawOffer(offer.id, 'withdraw'))
                      }
                      className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center text-brand-muted hover:text-brand-orange font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Withdraw offer
                    </button>
                  </div>
                )}

                {offer.status === 'Accepted' && (
                  <div className="rounded-xl bg-brand-green-soft p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {offer.consumedByOrderRef ? (
                      <div className="text-xs font-semibold text-brand-green-dark">
                        Order placed ({offer.consumedByOrderRef}) at agreed price {formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)}.
                      </div>
                    ) : isOutOfStock ? (
                      <div className="text-xs font-semibold text-brand-orange">
                        This listing is no longer in stock and cannot be purchased.
                      </div>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-brand-green-dark">
                          {offer.optimistic
                            ? `Confirming agreed price (${formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)})…`
                            : `Price locked in at ${formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)} (Original asking price: `}
                          {!offer.optimistic && (
                            <>
                              <span className="line-through">{formatCedi(offer.askingPrice)}</span>).
                            </>
                          )}
                        </p>
                        <button
                          type="button"
                          disabled={Boolean(offer.optimistic)}
                          onClick={() => handleCheckoutAgreed(offer.id)}
                          className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:cursor-wait"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          {offer.optimistic
                            ? 'Confirming…'
                            : `Checkout at ${formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)}`}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {canReOffer && product && (
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-brand-muted">
                      This negotiation is closed ({offer.status.toLowerCase()}), and the item is still available.
                    </p>
                    <button
                      type="button"
                      onClick={() => openOfferModal(product.id)}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer"
                    >
                      <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                      Make a new offer
                    </button>
                  </div>
                )}

                {/* Negotiation History */}
                <div className="pt-2 border-t border-brand-border">
                  <p className="text-[11px] font-semibold text-brand-muted mb-2">Negotiation history</p>
                  <div className="space-y-1.5">
                    {offer.history.map((ev) => (
                      <div key={ev.id} className="text-xs flex items-start justify-between gap-3">
                        <div className="text-brand-ink">
                          <span className="font-semibold capitalize">{ev.actor}</span>{' '}
                          <span>{ev.action}</span>{' '}
                          <span className="font-semibold tabular-nums">{formatCedi(ev.amount)}</span>
                          {ev.message && <span className="text-brand-muted"> — “{ev.message}”</span>}
                        </div>
                        <span className="text-[11px] text-brand-muted shrink-0">
                          {formatRelativeDate(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-brand-muted pt-2">
        Negotiations are subject to item availability and our{' '}
        <Link to="/buyer-policy" className="font-semibold text-brand-green hover:underline">
          Buyer Policy
        </Link>{' '}
        and{' '}
        <Link to="/dispute-resolution" className="font-semibold text-brand-green hover:underline">
          Dispute Resolution Policy
        </Link>
        .
      </p>
    </div>
  );
}

import { useState } from 'react';
import { Check, Eye, Handshake, Info, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { DEMO_SELLER_ID, useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { getOfferTurnDescriptor } from '../lib/marketplaceRules';
import { Link } from '../lib/router';
import { getSwatchLabel } from '../lib/swatches';
import { ProductMedia } from '../components/ProductMedia';
import { SellerOrdersPanel } from './SupabaseOrdersPages';

export function SellerDashboardPage() {
  const {
    sellerOwnListings,
    sellerListingsLoading,
    sellerListingsError,
    refreshSellerListings,
    catalogSource,
    orders,
    offers,
    offersLoading,
    offersError,
    refreshOffers,
    user,
    getProductById,
    toggleProductAvailability,
    deleteSellerProduct,
    sellerAcceptOffer,
    sellerRejectOffer,
    sellerCounterOffer,
  } = useMarketplace();
  const { user: firebaseUser, loading: authLoading, profile: firebaseProfile } = useFirebaseAuth();

  const [counterOpenId, setCounterOpenId] = useState<string | null>(null);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, { amount: string; message: string }>>({});
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [listingActionError, setListingActionError] = useState<string | null>(null);

  if (catalogSource === 'supabase' && authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-sm font-medium text-brand-muted">Loading your seller portal...</p>
      </div>
    );
  }

  if (catalogSource === 'supabase' && !firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display font-bold text-2xl text-brand-ink">Seller Dashboard</h1>
        <p className="text-sm text-brand-muted">
          Sign in to publish items, upload garment photos, and manage your persistent marketplace listings.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            to="/login?next=%2Fseller%2Fdashboard"
            className="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            Sign in to seller portal
          </Link>
          <Link
            to="/sell"
            className="inline-flex items-center px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Learn about selling
          </Link>
        </div>
      </div>
    );
  }

  const sellerProducts = sellerOwnListings;

  const visibleOffers =
    catalogSource === 'supabase'
      ? offers.filter((o) => o.sellerId === firebaseUser?.uid)
      : offers;

  const sortedOffers = [...visibleOffers].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const activeListingsCount = sellerProducts.filter(
    (p) => p.active !== false && p.stock > 0
  ).length;

  const soldListingsCount = sellerProducts.filter(
    (p) => p.active === false || p.stock === 0
  ).length;

  const simulatedSoldItemsFromOrders = orders.reduce((sum, order) => {
    const matching = order.items.filter(
      (item) => item.sellerId === DEMO_SELLER_ID || sellerProducts.some((sp) => sp.id === item.productId)
    );
    return sum + matching.reduce((s, m) => s + m.quantity, 0);
  }, 0);

  const simulatedEarnings = orders.reduce((sum, order) => {
    const matching = order.items.filter(
      (item) => item.sellerId === DEMO_SELLER_ID || sellerProducts.some((sp) => sp.id === item.productId)
    );
    return sum + matching.reduce((s, m) => s + m.price * m.quantity, 0);
  }, 0);

  const totalProductsSold = Math.max(soldListingsCount, simulatedSoldItemsFromOrders);

  const runOfferAction = async (offerId: string, action: () => Promise<boolean>) => {
    if (busyOfferId) return false;
    setBusyOfferId(offerId);
    try {
      return await action();
    } finally {
      setBusyOfferId((prev) => (prev === offerId ? null : prev));
    }
  };

  const handleSendCounter = async (offerId: string) => {
    const draft = counterDrafts[offerId];
    const amt = Number(draft?.amount || 0);
    const ok = await runOfferAction(offerId, () =>
      sellerCounterOffer(offerId, amt, draft?.message)
    );
    if (ok) {
      setCounterOpenId(null);
    }
  };

  const handleToggleAvailability = async (listingId: string) => {
    setListingActionError(null);
    setBusyListingId(listingId);
    try {
      await toggleProductAvailability(listingId);
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : 'Could not update listing availability.'
      );
    } finally {
      setBusyListingId(null);
    }
  };

  const handleDeleteListing = async (listingId: string) => {
    setListingActionError(null);
    setBusyListingId(listingId);
    try {
      await deleteSellerProduct(listingId);
    } catch (err) {
      setListingActionError(
        err instanceof Error ? err.message : 'Could not delete listing.'
      );
    } finally {
      setBusyListingId(null);
    }
  };

  const shopHeading =
    catalogSource === 'supabase'
      ? firebaseProfile?.full_name || firebaseUser?.displayName || 'Your Seller Closet'
      : user?.shopName || 'Madina Thrift Rack';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-green">
            {shopHeading} · Seller Portal
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink mt-0.5">
            Seller Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/offers"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Buyer Offers view
          </Link>
          <Link
            to="/seller/add"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add product
          </Link>
        </div>
      </div>

      {/* Accurate Persistence & Simulated Metrics Disclosure */}
      <div className="rounded-xl bg-brand-stone border border-brand-border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-brand-ink">
        <Info className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
        <p>
          {catalogSource === 'supabase' ? (
            <>
              <strong>Live Listings, Offers + COD Orders:</strong> Listings, product photos, buyer/seller offers, and order fulfilment are saved persistently to Supabase. Summary KPI earnings above remain local previews. All listings remain subject to our{' '}
            </>
          ) : (
            <>
              <strong>Simulated Seller Workspace:</strong> Earnings, orders, and incoming offers below operate on local browser demo data. All listings remain subject to our{' '}
            </>
          )}
          <Link to="/seller-policy" className="font-semibold text-brand-green hover:underline">
            Seller Policy
          </Link>{' '}
          and{' '}
          <Link to="/prohibited-items" className="font-semibold text-brand-green hover:underline">
            Prohibited Items Policy
          </Link>
          .
        </p>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5">
          <p className="text-xs text-brand-muted">Total listings</p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-brand-ink tabular-nums mt-1">
            {sellerProducts.length}
          </p>
        </div>
        <div className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5">
          <p className="text-xs text-brand-muted">Active listings</p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-brand-green tabular-nums mt-1">
            {activeListingsCount}
          </p>
        </div>
        <div className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5">
          <p className="text-xs text-brand-muted">Products sold (Simulated)</p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-brand-ink tabular-nums mt-1">
            {totalProductsSold}
          </p>
        </div>
        <div className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5">
          <p className="text-xs text-brand-muted">Simulated earnings</p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-brand-ink tabular-nums mt-1">
            {formatCedi(simulatedEarnings)}
          </p>
        </div>
      </div>

      {/* OFFERS SECTION (Core Negotiation Management) */}
      <section id="seller-offers" className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
        <div className="p-5 border-b border-brand-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Handshake className="w-5 h-5 text-brand-green" />
            <div>
              <h2 className="font-display font-bold text-lg text-brand-ink">Offers</h2>
              <p className="text-xs text-brand-muted">
                Review incoming buyer offers, accept prices, reject, or send counteroffers
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {catalogSource === 'supabase' && (
              <button
                type="button"
                onClick={() => void refreshOffers()}
                disabled={offersLoading}
                aria-label="Sync incoming offers"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-xs font-semibold text-brand-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-brand-green ${offersLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Sync
              </button>
            )}
            <span className="text-xs font-semibold text-brand-muted tabular-nums">
              {sortedOffers.length} {sortedOffers.length === 1 ? 'negotiation' : 'negotiations'}
            </span>
          </div>
        </div>

        {catalogSource === 'supabase' && offersError && (
          <div className="p-4 border-b border-brand-border bg-brand-danger/5 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-danger">
            <span>{offersError}</span>
            <button
              type="button"
              onClick={() => void refreshOffers()}
              className="px-3 py-1 rounded-lg border border-brand-danger/40 font-semibold hover:bg-brand-danger/10 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {catalogSource === 'supabase' && offersLoading && sortedOffers.length === 0 ? (
          <div className="p-8 text-center text-sm text-brand-muted">
            Loading incoming buyer offers…
          </div>
        ) : sortedOffers.length === 0 ? (
          <div className="p-8 text-center text-sm text-brand-muted">
            {catalogSource === 'supabase'
              ? 'No incoming buyer offers on your listings yet.'
              : 'No incoming buyer offers yet. Click “Make an Offer” on any listing to test.'}
          </div>
        ) : (
          <div className="divide-y divide-brand-border">
            {sortedOffers.map((offer) => {
              const product = getProductById(offer.productId);
              const turn = getOfferTurnDescriptor(offer);
              const isOpen = turn.isOpen;
              const listingAvailable = Boolean(
                product && product.stock > 0 && product.active !== false
              );
              const canRespond = isOpen && listingAvailable;
              const awaitingSellerTurn = turn.sellerCanAct;
              const isBusy = busyOfferId === offer.id;

              return (
                <div key={offer.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {product && (
                        <div className="w-16 aspect-[4/3] rounded-lg overflow-hidden bg-brand-stone border border-brand-border shrink-0">
                          <ProductMedia
                            imageUrl={product.imageUrl}
                            garmentArt={product.garmentArt}
                            title={product.title}
                          />
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              offer.status === 'Accepted'
                                ? 'bg-brand-green-soft text-brand-green-dark'
                                : offer.status === 'Pending' || offer.status === 'Countered'
                                  ? 'bg-brand-orange/15 text-brand-ink'
                                  : 'bg-brand-stone text-brand-muted'
                            }`}
                          >
                            {offer.status}
                          </span>
                          {canRespond && awaitingSellerTurn && (
                            <span className="px-2 py-0.5 rounded bg-brand-green-soft text-brand-green-dark text-[11px] font-bold">
                              Your turn to respond
                            </span>
                          )}
                          {offer.optimistic && (
                            <span className="text-[11px] font-semibold text-brand-muted">
                              Saving…
                            </span>
                          )}
                          <span className="text-xs text-brand-muted">
                            Buyer: <strong className="text-brand-ink">{offer.buyerName}</strong> ·{' '}
                            {formatRelativeDate(offer.updatedAt)}
                          </span>
                        </div>
                        <Link
                          to={product ? `/product/${product.id}` : '/'}
                          className="font-display font-semibold text-sm text-brand-ink hover:text-brand-green block truncate"
                        >
                          {product?.title || offer.productTitle || 'Listing unavailable'}
                        </Link>
                        <p className="text-xs text-brand-muted tabular-nums">
                          Original asking: {formatCedi(offer.askingPrice)} · Proposed:{' '}
                          <strong className="text-brand-ink">
                            {formatCedi(offer.agreedPrice ?? offer.currentProposedPrice)}
                          </strong>
                        </p>
                        {canRespond && !awaitingSellerTurn && (
                          <p className="text-xs text-brand-muted">
                            {turn.sellerLabel}
                            {catalogSource === 'local' && (
                              <>
                                {' '}
                                (
                                <Link to="/offers" className="text-brand-green font-semibold hover:underline">
                                  Respond as buyer in Offers view
                                </Link>
                                )
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    {canRespond && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {awaitingSellerTurn && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runOfferAction(offer.id, () => sellerAcceptOffer(offer.id))
                              }
                              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Accept {formatCedi(offer.currentProposedPrice)}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-expanded={counterOpenId === offer.id}
                              onClick={() => {
                                setCounterOpenId(counterOpenId === offer.id ? null : offer.id);
                                setCounterDrafts((prev) => ({
                                  ...prev,
                                  [offer.id]: prev[offer.id] || {
                                    amount: String(
                                      Math.round((offer.askingPrice + offer.currentProposedPrice) / 2)
                                    ),
                                    message: '',
                                  },
                                }));
                              }}
                              className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-xs font-semibold text-brand-ink cursor-pointer disabled:opacity-50"
                            >
                              Counteroffer
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runOfferAction(offer.id, () => sellerRejectOffer(offer.id))
                          }
                          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-muted hover:text-brand-orange cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {counterOpenId === offer.id && awaitingSellerTurn && (
                    <div className="bg-brand-cream border border-brand-border rounded-lg p-3 flex flex-col sm:flex-row gap-2">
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
                        placeholder="Counter price (GH₵)"
                        aria-label="Counteroffer price in GH₵"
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
                        placeholder="Optional message to buyer..."
                        aria-label="Optional message to buyer"
                        className="flex-1 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-base sm:text-sm"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSendCounter(offer.id)}
                        className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Sending…' : 'Send counteroffer'}
                      </button>
                    </div>
                  )}

                  {/* Negotiation History */}
                  <div className="bg-brand-cream/50 rounded-lg px-3 py-2 space-y-1 text-xs">
                    {offer.history.map((ev) => (
                      <div key={ev.id} className="flex items-start justify-between gap-3">
                        <span className="text-brand-ink">
                          <strong className="capitalize">{ev.actor}</strong> {ev.action}{' '}
                          <strong className="tabular-nums">{formatCedi(ev.amount)}</strong>
                          {ev.message ? ` — “${ev.message}”` : ''}
                        </span>
                        <span className="text-[11px] text-brand-muted shrink-0">
                          {formatRelativeDate(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Product Management */}
      <section className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
        <div className="p-5 border-b border-brand-border flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg text-brand-ink">Manage listings</h2>
            <p className="text-xs text-brand-muted mt-0.5">
              Toggle item availability or remove listings you added
            </p>
          </div>
          <Link
            to="/seller/add"
            className="text-xs font-semibold text-brand-green hover:underline whitespace-nowrap"
          >
            + List another item
          </Link>
        </div>

        {(listingActionError || sellerListingsError) && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-lg border border-brand-danger/40 bg-brand-danger/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-brand-danger"
          >
            <span>{listingActionError || sellerListingsError}</span>
            {sellerListingsError && (
              <button
                type="button"
                onClick={() => void refreshSellerListings()}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {sellerListingsLoading && sellerProducts.length === 0 ? (
          <div className="p-8 text-center text-sm text-brand-muted">
            Loading your listings...
          </div>
        ) : sellerProducts.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-brand-muted">
              You have not published any listings yet.
            </p>
            <Link
              to="/seller/add"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              List your first item
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-brand-border">
            {sellerProducts.map((item) => {
              const isAvailable = item.active !== false && item.stock > 0;
              const isRowBusy = busyListingId === item.id;
              const canDelete = Boolean(
                item.isUserListing || (firebaseUser && item.sellerId === firebaseUser.uid)
              );
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 aspect-[4/3] rounded-lg overflow-hidden bg-brand-stone border border-brand-border shrink-0">
                      <ProductMedia
                        imageUrl={item.imageUrl}
                        garmentArt={item.garmentArt}
                        title={item.title}
                      />
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/product/${item.id}`}
                        className="font-display font-semibold text-sm text-brand-ink hover:text-brand-green truncate block"
                      >
                        {item.title}
                      </Link>
                      <p className="text-xs text-brand-muted mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{item.condition}</span>
                        <span aria-hidden="true">·</span>
                        <span>Size {item.size}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-[2px] border border-black/15 inline-block shrink-0"
                            style={{ backgroundColor: item.garmentArt.primaryColor }}
                            aria-hidden="true"
                          />
                          <span>{getSwatchLabel(item.garmentArt.primaryColor)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.location}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-brand-ink tabular-nums">
                          {formatCedi(item.price)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded ${
                        isAvailable
                          ? 'bg-brand-green-soft text-brand-green-dark'
                          : 'bg-brand-stone text-brand-muted'
                      }`}
                    >
                      {isAvailable ? `Active (${item.stock})` : 'Sold out'}
                    </span>

                    <Link
                      to={`/seller/edit/${item.id}`}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-green hover:bg-brand-cream transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                      <span>Edit</span>
                    </Link>

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => void handleToggleAvailability(item.id)}
                      className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-cream disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isRowBusy
                        ? 'Updating...'
                        : isAvailable
                          ? 'Mark sold out'
                          : 'Restock'}
                    </button>

                    <Link
                      to={`/product/${item.id}`}
                      ariaLabel={`View ${item.title}`}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2 rounded-lg border border-brand-border text-brand-ink hover:bg-brand-cream"
                    >
                      <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    </Link>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => void handleDeleteListing(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2 rounded-lg border border-brand-border text-brand-muted hover:text-brand-orange disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {catalogSource === 'supabase' ? (
        <SellerOrdersPanel />
      ) : (
      /* Recent Orders */
      <section className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
        <div className="p-5 border-b border-brand-border">
          <h2 className="font-display font-bold text-lg text-brand-ink">Recent orders (Simulated)</h2>
          <p className="text-xs text-brand-muted mt-0.5">
            Orders submitted via checkout appear here automatically
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand-cream text-xs text-brand-muted border-b border-brand-border">
              <tr>
                <th className="py-3 px-4 font-semibold">Reference</th>
                <th className="py-3 px-4 font-semibold">Buyer</th>
                <th className="py-3 px-4 font-semibold">Location</th>
                <th className="py-3 px-4 font-semibold">Payment</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {orders.map((order) => (
                <tr key={order.reference} className="hover:bg-brand-cream/40">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-green">
                    <Link to={`/order-confirmation/${encodeURIComponent(order.reference)}`} className="hover:underline">
                      {order.reference}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-brand-ink">
                    <p className="font-medium">{order.customerName}</p>
                    <p className="text-xs text-brand-muted">{formatRelativeDate(order.createdAt)}</p>
                  </td>
                  <td className="py-3 px-4 text-brand-muted">{order.deliveryLocation}</td>
                  <td className="py-3 px-4 text-brand-muted">{order.paymentMethod}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-brand-ink">{order.status}</td>
                  <td className="py-3 px-4 text-right font-semibold text-brand-ink tabular-nums">
                    {formatCedi(order.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Flag, MapPin, MessageSquare, Send, ShieldCheck, Star, Store } from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { deriveConversationMessageStreamState } from '../lib/supabase/messaging';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { Link } from '../lib/router';
import { ProductCard } from '../components/ProductCard';
import { ProductMedia } from '../components/ProductMedia';
import { ReportModal, ReportTarget } from '../components/ReportModal';
import { SignedMessageAttachment } from '../components/SignedMessageAttachment';
import { EmptyStateCard } from '../components/ui/Primitives';

export function SellerProfilePage({ sellerId }: { sellerId: string }) {
  const {
    products,
    getSellerById,
    messages,
    sendMessageToSeller,
    markThreadRead,
    setActiveChatSeller,
    getReviewsForSeller,
    getSellerRatingSummary,
    catalogLoading,
  } = useMarketplace();
  const { user: firebaseUser } = useFirebaseAuth();
  const {
    messagingEnabled,
    identity,
    conversations,
    messagesByConversationId,
    messagesLoadingByConversationId,
    messagesLoadedByConversationId,
    messagesErrorByConversationId,
    loadConversationMessages,
    openConversationForListing,
    sendConversationMessage,
    markConversationAsRead,
  } = useMessaging();

  const seller = getSellerById(sellerId);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const sellerListings = useMemo(
    () =>
      seller
        ? products.filter((p) => p.sellerId === seller.id && p.active !== false && p.stock > 0)
        : [],
    [seller, products]
  );

  useEffect(() => {
    setSelectedListingId(sellerListings[0]?.id ?? null);
  }, [sellerId, sellerListings]);

  const activeSelectedListing = useMemo(
    () => sellerListings.find((p) => p.id === selectedListingId) ?? sellerListings[0] ?? null,
    [sellerListings, selectedListingId]
  );

  const isOwnShop = Boolean(firebaseUser && seller && firebaseUser.uid === seller.id);

  const activeConversation = useMemo(() => {
    if (!messagingEnabled || !seller || !identity) return null;
    const matches = conversations.filter(
      (c) => c.buyerUid === identity.firebaseUid && c.sellerUid === seller.id
    );
    if (matches.length === 0) return null;
    if (activeSelectedListing) {
      return matches.find((c) => c.listingId === activeSelectedListing.id) ?? null;
    }
    return matches[0];
  }, [messagingEnabled, seller, identity, conversations, activeSelectedListing]);

  const targetListingId = activeSelectedListing?.id ?? activeConversation?.listingId ?? null;
  const targetListingTitle =
    activeSelectedListing?.title ?? activeConversation?.listingTitleSnapshot ?? null;

  // Demo mode active read tracking
  useEffect(() => {
    if (messagingEnabled || !seller) return;
    markThreadRead(seller.id);
    setActiveChatSeller(seller.id);
    return () => setActiveChatSeller(null);
  }, [messagingEnabled, seller, markThreadRead, setActiveChatSeller]);

  // Supabase mode: load messages & mark read when conversation exists
  useEffect(() => {
    if (!messagingEnabled || !activeConversation || !identity) return;
    void loadConversationMessages(activeConversation.id).then(() => {
      void markConversationAsRead(activeConversation.id);
    });
  }, [messagingEnabled, activeConversation?.id, identity, loadConversationMessages, markConversationAsRead]);

  if (!seller && catalogLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <p className="text-sm font-medium text-brand-muted">Loading seller shop...</p>
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <EmptyStateCard
          icon={Store}
          tone="neutral"
          title="Seller not found"
          description="This shop profile is unavailable or no longer active."
          primaryAction={{ label: 'Back to marketplace', to: '/' }}
        />
      </div>
    );
  }

  const sellerReviews = getReviewsForSeller(seller.id);
  const ratingSummary = getSellerRatingSummary(seller.id);
  const demoThread = messages.filter((m) => m.sellerId === seller.id);
  const supabaseThread = activeConversation
    ? messagesByConversationId[activeConversation.id] ?? []
    : [];
  const loadingThread = activeConversation
    ? Boolean(messagesLoadingByConversationId[activeConversation.id])
    : false;
  const loadedThread = activeConversation
    ? Boolean(messagesLoadedByConversationId[activeConversation.id])
    : true;
  const threadLoadError = activeConversation
    ? messagesErrorByConversationId[activeConversation.id] ?? null
    : null;
  const threadStreamState = deriveConversationMessageStreamState({
    messageCount: supabaseThread.length,
    loading: loadingThread,
    loaded: loadedThread,
    error: threadLoadError,
  });

  const initials = seller.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const inboxUrl = activeConversation
    ? `/messages?conversation=${encodeURIComponent(activeConversation.id)}`
    : `/messages?seller=${encodeURIComponent(seller.id)}${
        targetListingId ? `&product=${encodeURIComponent(targetListingId)}` : ''
      }${targetListingTitle ? `&title=${encodeURIComponent(targetListingTitle)}` : ''}`;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;

    if (!messagingEnabled) {
      sendMessageToSeller(seller.id, trimmed, targetListingId ?? undefined);
      setDraft('');
      return;
    }

    if (!firebaseUser || isOwnShop || !targetListingId || sending) return;
    setChatError(null);
    setSending(true);
    try {
      const conv =
        activeConversation ??
        (await openConversationForListing({
          sellerUid: seller.id,
          listingId: targetListingId,
          listingTitle: targetListingTitle ?? undefined,
        }));
      const ok = await sendConversationMessage(conv.id, trimmed);
      if (ok) {
        setDraft('');
      } else {
        setChatError('Message could not be sent. Please retry below.');
      }
    } catch (err) {
      setChatError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to send message right now. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link to="/" className="text-xs font-semibold text-brand-green hover:underline">
        ← Back to all listings
      </Link>

      {/* Seller Header + Conversation Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 ui-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0 flex-1">
              <div
                className="w-16 h-16 rounded-xl text-white font-display font-extrabold text-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: seller.avatarColor }}
                aria-hidden="true"
              >
                {initials}
              </div>
              <div className="space-y-1 min-w-0">
                <h1 className="font-display font-bold text-2xl text-brand-ink break-anywhere">
                  {seller.shopName}
                </h1>
                <p className="text-sm text-brand-muted flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-brand-ink">{seller.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-green" />
                    {seller.location}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Joined {seller.joinedYear}</span>
                </p>
              </div>
            </div>

            {!isOwnShop && (
              <button
                type="button"
                onClick={() =>
                  setReportTarget({
                    type: 'seller',
                    id: seller.id,
                    label: `${seller.shopName} (${seller.name})`,
                  })
                }
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-danger hover:bg-brand-cream cursor-pointer shrink-0"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                Report seller
              </button>
            )}
          </div>

          <p className="text-sm text-brand-ink leading-relaxed break-anywhere">{seller.bio}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-brand-border text-sm">
            <div>
              <p className="text-xs text-brand-muted">Active listings</p>
              <p className="font-display font-bold text-lg text-brand-ink tabular-nums">
                {sellerListings.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Member since</p>
              <p className="font-display font-bold text-lg text-brand-ink tabular-nums">
                {seller.joinedYear}
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Buyer reviews</p>
              <p className="font-display font-bold text-lg text-brand-ink tabular-nums">
                {ratingSummary.average !== null
                  ? `${ratingSummary.average.toFixed(1)} ★ (${ratingSummary.count})`
                  : 'No reviews yet'}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-brand-green-soft/45 border border-brand-green/25 px-3.5 py-2.5 flex items-start gap-2 text-xs text-brand-muted">
            <ShieldCheck className="w-4 h-4 text-brand-green shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Meet in public places when buying locally and inspect items before completing payment. See our{' '}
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
        </div>

        {/* Contact Seller Chat */}
        <div className="lg:col-span-5 ui-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-brand-border flex items-center justify-between gap-2 bg-brand-cream/60">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-brand-green shrink-0" />
              <h2 className="font-display font-bold text-sm text-brand-ink truncate">
                {isOwnShop ? 'Your Seller Inbox' : `Message ${seller.name}`}
              </h2>
            </div>
            <Link
              to={isOwnShop ? '/messages' : inboxUrl}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center px-1 text-xs sm:text-[11px] font-semibold text-brand-green hover:underline shrink-0"
            >
              Open in inbox →
            </Link>
          </div>

          {messagingEnabled && isOwnShop ? (
            <div className="p-5 text-center space-y-3 bg-brand-cream/30">
              <p className="text-xs text-brand-muted">
                This is your public shop profile. View and reply to buyer inquiries from your inbox.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  to="/messages"
                  className="inline-flex items-center px-3.5 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold hover:bg-brand-green-dark"
                >
                  Open Messages
                </Link>
                <Link
                  to="/seller/dashboard"
                  className="inline-flex items-center px-3.5 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
                >
                  Seller Dashboard
                </Link>
              </div>
            </div>
          ) : messagingEnabled && !firebaseUser ? (
            <div className="p-6 text-center space-y-3 bg-brand-cream/30">
              <p className="text-xs text-brand-muted">
                Sign in to message {seller.shopName} about sizing, condition, or pickup in {seller.location}.
              </p>
              <Link
                to={`/login?next=${encodeURIComponent(`/seller-profile/${seller.id}`)}`}
                className="inline-flex items-center px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors"
              >
                Sign in to message seller
              </Link>
            </div>
          ) : messagingEnabled ? (
            <>
              {activeSelectedListing && (
                <div className="px-3.5 py-2.5 border-b border-brand-border bg-brand-surface space-y-2">
                  <div className="flex items-center justify-between gap-2.5">
                    <Link
                      to={`/product/${activeSelectedListing.id}`}
                      className="flex items-center gap-2.5 min-w-0 flex-1 group"
                    >
                      <div className="w-10 aspect-[4/3] rounded-md overflow-hidden bg-brand-stone border border-brand-border shrink-0">
                        <ProductMedia
                          imageUrl={
                            activeSelectedListing.images?.[0] || activeSelectedListing.imageUrl
                          }
                          garmentArt={activeSelectedListing.garmentArt}
                          title={activeSelectedListing.title}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-brand-ink group-hover:text-brand-green truncate">
                          {activeSelectedListing.title}
                        </p>
                        <p className="text-[11px] text-brand-muted tabular-nums">
                          {formatCedi(activeSelectedListing.price)} · Size {activeSelectedListing.size}
                        </p>
                      </div>
                    </Link>
                    <Link
                      to={`/product/${activeSelectedListing.id}`}
                      className="text-[11px] font-semibold text-brand-green hover:underline shrink-0"
                    >
                      View listing
                    </Link>
                  </div>
                  {sellerListings.length > 1 && (
                    <label className="block">
                      <span className="sr-only">Select listing to inquire about</span>
                      <select
                        value={activeSelectedListing.id}
                        onChange={(e) => setSelectedListingId(e.target.value)}
                        aria-label="Select listing to ask seller about"
                        className="w-full rounded-lg border border-brand-border bg-brand-cream px-2.5 py-1.5 text-xs text-brand-ink focus:outline-none focus:border-brand-green"
                      >
                        {sellerListings.map((item) => (
                          <option key={item.id} value={item.id}>
                            Asking about: {item.title} ({formatCedi(item.price)})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              <div className="p-4 space-y-3 max-h-64 overflow-y-auto overscroll-contain bg-brand-cream/30">
                {threadStreamState === 'loading' ? (
                  <p className="text-xs text-brand-muted text-center py-6">
                    Loading conversation...
                  </p>
                ) : threadStreamState === 'error' && activeConversation ? (
                  <div className="text-center py-6 space-y-2">
                    <p className="text-xs text-brand-danger">
                      {threadLoadError || 'Unable to load conversation.'}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void loadConversationMessages(activeConversation.id, { force: true })
                      }
                      className="text-xs font-semibold text-brand-green hover:underline cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : threadStreamState === 'empty' ? (
                  <p className="text-xs text-brand-muted text-center py-6">
                    {targetListingId
                      ? `Ask about sizing, condition, or pickup in ${seller.location}.`
                      : 'This seller has no active listings to inquire about right now.'}
                  </p>
                ) : (
                  supabaseThread.map((msg) => {
                    const isOwn = msg.senderUid === identity?.firebaseUid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-sm sm:text-xs leading-relaxed break-anywhere space-y-1.5 ${
                            isOwn
                              ? 'bg-brand-green text-white'
                              : 'bg-brand-surface border border-brand-border text-brand-ink'
                          }`}
                        >
                          {(msg.attachmentKey || msg.localPreviewUrl) && (
                            <SignedMessageAttachment
                              attachmentKey={msg.attachmentKey}
                              conversationId={msg.conversationId}
                              localPreviewUrl={msg.localPreviewUrl}
                              isSending={msg.deliveryState === 'sending'}
                              isOwn={isOwn}
                            />
                          )}
                          {msg.body ? <span>{msg.body}</span> : null}
                        </div>
                        <span className="text-[10px] text-brand-muted mt-0.5 inline-flex items-center gap-1">
                          {isOwn ? 'You' : seller.name} ·{' '}
                          {formatRelativeDate(msg.createdAt ?? new Date().toISOString())}
                          {isOwn && msg.deliveryState === 'failed' && activeConversation && (
                            <button
                              type="button"
                              onClick={() =>
                                void sendConversationMessage(
                                  activeConversation.id,
                                  msg.body,
                                  { retryClientMessageId: msg.clientMessageId ?? undefined }
                                )
                              }
                              className="text-brand-danger font-semibold hover:underline cursor-pointer"
                            >
                              Retry
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })
                )}
                {chatError && (
                  <p className="text-xs text-brand-danger text-center">{chatError}</p>
                )}
              </div>

              <form onSubmit={handleSend} className="p-3 border-t border-brand-border flex items-center gap-2 bg-brand-surface">
                <input
                  type="text"
                  enterKeyHint="send"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={!targetListingId || sending}
                  placeholder={
                    targetListingId ? `Message ${seller.name}...` : 'No active listings to message'
                  }
                  aria-label={`Message ${seller.name}`}
                  className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-base sm:text-xs text-brand-ink disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || !targetListingId || sending}
                  aria-label="Send message"
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-3.5 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="p-4 space-y-3 max-h-64 overflow-y-auto overscroll-contain bg-brand-cream/30">
                {demoThread.length === 0 ? (
                  <p className="text-xs text-brand-muted text-center py-6">
                    Ask about sizing, condition, or pickup in {seller.location}.
                  </p>
                ) : (
                  demoThread.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.sender === 'buyer' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3 py-2 text-sm sm:text-xs leading-relaxed break-anywhere ${
                          msg.sender === 'buyer'
                            ? 'bg-brand-green text-white'
                            : 'bg-brand-surface border border-brand-border text-brand-ink'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] text-brand-muted mt-0.5">
                        {msg.senderName} · {formatRelativeDate(msg.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSend} className="p-3 border-t border-brand-border flex items-center gap-2 bg-brand-surface">
                <input
                  type="text"
                  enterKeyHint="send"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${seller.name}...`}
                  aria-label={`Message ${seller.name}`}
                  className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-base sm:text-xs text-brand-ink"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-3.5 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Seller Active Listings */}
      <section className="space-y-4">
        <h2 className="font-display font-bold text-xl text-brand-ink">
          Listings from {seller.shopName} ({sellerListings.length})
        </h2>
        {sellerListings.length === 0 ? (
          <p className="text-sm text-brand-muted">This seller currently has no active listings.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {sellerListings.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Verified Buyer Reviews */}
      <section className="space-y-4 pt-6 border-t border-brand-border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-xl text-brand-ink">
              Buyer Reviews ({sellerReviews.length})
            </h2>
            <p className="text-xs text-brand-muted mt-0.5">
              Comments left by shoppers after receiving their delivered items.
            </p>
          </div>
          <Link to="/orders" className="text-xs font-semibold text-brand-green hover:underline">
            Leave a review on your delivered orders →
          </Link>
        </div>

        {sellerReviews.length === 0 ? (
          <div className="bg-brand-surface border border-brand-border rounded-xl p-6 text-sm text-brand-muted">
            No written reviews yet for {seller.shopName}. Buyers can rate and comment from My Orders once their parcel arrives.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sellerReviews.map((review) => (
              <article
                key={review.id}
                className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="inline-flex items-center gap-0.5"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx < review.rating
                            ? 'fill-brand-yellow text-brand-yellow'
                            : 'text-brand-border'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] text-brand-muted">
                    {formatRelativeDate(review.createdAt)}
                  </span>
                </div>

                <p className="text-sm text-brand-ink leading-relaxed">{review.comment}</p>

                <div className="pt-2 border-t border-brand-border/60 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-brand-muted">
                  <span className="font-semibold text-brand-ink">{review.buyerName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{review.buyerLocation}</span>
                  {review.fitFeedback && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-brand-green font-medium">{review.fitFeedback}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <Link
                    to={`/product/${review.productId}`}
                    className="hover:text-brand-green truncate max-w-[220px]"
                  >
                    {review.productTitle}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}

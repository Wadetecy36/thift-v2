import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Flag,
  Handshake,
  MapPin,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { ProductMedia } from '../components/ProductMedia';
import { ReportModal, ReportTarget } from '../components/ReportModal';

const QUICK_PROMPTS = [
  'Is this still available?',
  'Can you share measurements or fit details?',
  'Where can we meet for pickup?',
  'Would you consider a reasonable offer?',
];

export function MessagesPage() {
  const {
    sellers,
    messages,
    unreadMessagesCount,
    getUnreadCountForSeller,
    getProductById,
    sendMessageToSeller,
    markThreadRead,
    markAllMessagesRead,
    setActiveChatSeller,
    openOfferModal,
  } = useMarketplace();
  const { query, navigate } = useRouter();

  const querySellerId = query.get('seller');
  const queryProductId = query.get('product');

  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [threadSearch, setThreadSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(querySellerId));
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);

  const threads = useMemo(() => {
    const sellerIds = new Set<string>();
    messages.forEach((m) => sellerIds.add(m.sellerId));
    if (querySellerId && sellers.some((s) => s.id === querySellerId)) {
      sellerIds.add(querySellerId);
    }

    return Array.from(sellerIds)
      .map((sellerId) => {
        const seller = sellers.find((s) => s.id === sellerId);
        if (!seller) return null;
        const threadMsgs = messages
          .filter((m) => m.sellerId === sellerId)
          .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        const lastMessage = threadMsgs[threadMsgs.length - 1];
        const unread = getUnreadCountForSeller(sellerId);
        const latestProdId =
          (querySellerId === sellerId && queryProductId) ||
          [...threadMsgs].reverse().find((m) => m.productId)?.productId;
        const contextProduct = latestProdId ? getProductById(latestProdId) : undefined;
        return {
          seller,
          messages: threadMsgs,
          lastMessage,
          unread,
          contextProduct,
        };
      })
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .sort((a, b) => {
        if (querySellerId && a.seller.id === querySellerId && !a.lastMessage) return -1;
        if (querySellerId && b.seller.id === querySellerId && !b.lastMessage) return 1;
        const timeA = a.lastMessage ? new Date(a.lastMessage.timestamp).getTime() : 0;
        const timeB = b.lastMessage ? new Date(b.lastMessage.timestamp).getTime() : 0;
        return timeB - timeA;
      });
  }, [messages, sellers, querySellerId, queryProductId, getUnreadCountForSeller, getProductById]);

  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(() => {
    if (querySellerId) return querySellerId;
    return null;
  });

  useEffect(() => {
    if (querySellerId) {
      setSelectedSellerId(querySellerId);
      setMobileShowThread(true);
    } else {
      setMobileShowThread(false);
    }
  }, [querySellerId]);

  useEffect(() => {
    if (!selectedSellerId && threads.length > 0) {
      const firstUnread = threads.find((t) => t.unread > 0);
      setSelectedSellerId(firstUnread?.seller.id || threads[0].seller.id);
    }
  }, [selectedSellerId, threads]);

  const activeThread = useMemo(
    () => threads.find((t) => t.seller.id === selectedSellerId) || null,
    [threads, selectedSellerId]
  );

  // Lock background page scroll only when viewing a full-screen mobile thread (< 1024px)
  useEffect(() => {
    if (typeof window === 'undefined' || !mobileShowThread || !activeThread) return;
    const mq = window.matchMedia('(max-width: 1023px)');

    const applyOverflow = () => {
      document.body.style.overflow = mq.matches ? 'hidden' : '';
    };

    applyOverflow();
    mq.addEventListener('change', applyOverflow);
    return () => {
      mq.removeEventListener('change', applyOverflow);
      document.body.style.overflow = '';
    };
  }, [mobileShowThread, activeThread]);

  // Mark active thread read and notify context so incoming replies auto-read while open
  useEffect(() => {
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    const isVisible = Boolean(activeThread && (isDesktop || mobileShowThread));
    if (isVisible && activeThread) {
      markThreadRead(activeThread.seller.id);
      setActiveChatSeller(activeThread.seller.id);
    } else {
      setActiveChatSeller(null);
    }
    return () => setActiveChatSeller(null);
  }, [activeThread, mobileShowThread, markThreadRead, setActiveChatSeller]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, selectedSellerId, mobileShowThread]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return threads.filter((t) => {
      if (filterMode === 'unread' && t.unread === 0) return false;
      if (!q) return true;
      const hay = `${t.seller.shopName} ${t.seller.name} ${t.seller.location} ${t.contextProduct?.title || ''} ${t.lastMessage?.text || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [threads, filterMode, threadSearch]);

  const handleSelectThread = (sellerId: string) => {
    setSelectedSellerId(sellerId);
    setMobileShowThread(true);
    markThreadRead(sellerId);
    navigate(`/messages?seller=${encodeURIComponent(sellerId)}`);
  };

  const handleBackToList = () => {
    setMobileShowThread(false);
    setActiveChatSeller(null);
    if (querySellerId) {
      navigate('/messages');
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim()) return;
    sendMessageToSeller(
      activeThread.seller.id,
      draft,
      activeThread.contextProduct?.id
    );
    setDraft('');
    composerInputRef.current?.focus();
  };

  const handleQuickPrompt = (prompt: string) => {
    setDraft(prompt);
    composerInputRef.current?.focus();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-4 sm:space-y-5">
      {/* Header Row (hidden on mobile while an active thread is open full-screen) */}
      <div
        className={`flex-wrap items-end justify-between gap-3 sm:gap-4 pb-4 border-b border-brand-border ${
          mobileShowThread && activeThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-h1">Messages</h1>
            {unreadMessagesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-brand-orange text-white text-xs font-bold tabular-nums">
                {unreadMessagesCount} unread
              </span>
            )}
          </div>
          <p className="type-support mt-1">
            Direct buyer-to-seller chats about sizing, condition, and Ghana pickup or rider delivery.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {unreadMessagesCount > 0 && (
            <button
              type="button"
              onClick={markAllMessagesRead}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-xs font-semibold text-brand-ink transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
          <Link
            to="/shop"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center px-2 sm:px-0 text-xs sm:text-sm font-semibold text-brand-green hover:underline"
          >
            Browse listings
          </Link>
        </div>
      </div>

      {/* 2-Pane Inbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch lg:h-[640px]">
        {/* Left Pane: Thread List */}
        <aside
          className={`lg:col-span-4 bg-brand-surface border border-brand-border rounded-xl overflow-hidden flex flex-col min-h-[420px] lg:min-h-0 lg:h-full ${
            mobileShowThread && activeThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-brand-border space-y-2.5 bg-brand-cream/40 shrink-0">
            <div className="relative">
              <Search
                className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search sellers or items..."
                aria-label="Search conversations"
                className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-surface pl-9 pr-10 py-2 text-base sm:text-xs text-brand-ink placeholder:text-brand-muted focus:outline-none focus:border-brand-green"
              />
              {threadSearch && (
                <button
                  type="button"
                  onClick={() => setThreadSearch('')}
                  aria-label="Clear conversation search"
                  className="min-w-[40px] min-h-[40px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 rounded-md text-brand-muted hover:text-brand-ink cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-1.5 text-xs">
              <button
                type="button"
                aria-pressed={filterMode === 'all'}
                onClick={() => setFilterMode('all')}
                className={`min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-center ${
                  filterMode === 'all'
                    ? 'bg-brand-green text-white'
                    : 'bg-brand-surface border border-brand-border text-brand-ink hover:border-brand-green'
                }`}
              >
                All ({threads.length})
              </button>
              <button
                type="button"
                aria-pressed={filterMode === 'unread'}
                onClick={() => setFilterMode('unread')}
                className={`min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer tabular-nums text-center ${
                  filterMode === 'unread'
                    ? 'bg-brand-orange text-white'
                    : 'bg-brand-surface border border-brand-border text-brand-ink hover:border-brand-orange'
                }`}
              >
                Unread ({unreadMessagesCount})
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-brand-border/70">
            {filteredThreads.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <MessageSquare className="w-7 h-7 text-brand-muted mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-brand-ink">
                    {filterMode === 'unread'
                      ? 'All caught up'
                      : threadSearch
                        ? 'No matching conversations'
                        : 'No conversations yet'}
                  </p>
                  <p className="text-xs text-brand-muted">
                    {filterMode === 'unread'
                      ? 'You have no unread seller replies right now.'
                      : threadSearch
                        ? 'Try a different seller name or garment keyword.'
                        : 'Open any thrift listing and tap Message to start chatting.'}
                  </p>
                </div>
                {threadSearch ? (
                  <button
                    type="button"
                    onClick={() => setThreadSearch('')}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-green cursor-pointer"
                  >
                    Clear search
                  </button>
                ) : (
                  <Link
                    to="/shop"
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center px-4 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold"
                  >
                    Explore listings
                  </Link>
                )}
              </div>
            ) : (
              filteredThreads.map(({ seller, lastMessage, unread, contextProduct }) => {
                const isSelected = selectedSellerId === seller.id;
                const initials = seller.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <button
                    key={seller.id}
                    type="button"
                    onClick={() => handleSelectThread(seller.id)}
                    className={`w-full min-h-[72px] p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-brand-green-soft/70' : 'hover:bg-brand-cream/70 active:bg-brand-cream'
                    }`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <div
                        className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg text-white font-display font-bold text-xs flex items-center justify-center"
                        style={{ backgroundColor: seller.avatarColor }}
                        aria-hidden="true"
                      >
                        {initials}
                      </div>
                      {unread > 0 && (
                        <span
                          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-brand-orange ring-2 ring-brand-surface"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-brand-ink truncate">
                          {seller.shopName}
                        </p>
                        {lastMessage && (
                          <span className="text-[11px] text-brand-muted shrink-0 tabular-nums">
                            {formatRelativeDate(lastMessage.timestamp)}
                          </span>
                        )}
                      </div>

                      {contextProduct && (
                        <p className="text-[11px] font-medium text-brand-green truncate">
                          Re: {contextProduct.title}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            unread > 0 ? 'font-semibold text-brand-ink' : 'text-brand-muted'
                          }`}
                        >
                          {lastMessage
                            ? `${lastMessage.sender === 'buyer' ? 'You: ' : ''}${lastMessage.text}`
                            : 'Start a new conversation'}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-orange text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat Thread (Full-screen overlay on mobile < lg, card pane on desktop >= lg) */}
        <section
          aria-label={activeThread ? `Chat with ${activeThread.seller.shopName}` : 'Active conversation'}
          className={`lg:col-span-8 bg-brand-surface flex flex-col min-h-0 ${
            mobileShowThread && activeThread
              ? 'fixed inset-0 z-[45] h-[100dvh] lg:static lg:z-auto lg:h-full lg:border lg:border-brand-border lg:rounded-xl lg:overflow-hidden'
              : 'hidden lg:flex lg:h-full lg:border lg:border-brand-border lg:rounded-xl lg:overflow-hidden'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center">
                <MessageSquare className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display font-bold text-lg text-brand-ink">
                Select a conversation
              </h2>
              <p className="text-sm text-brand-muted max-w-sm">
                Choose a seller from the left to read replies, ask about sizing, or coordinate pickup.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Top Bar */}
              <div className="px-3 sm:px-4 py-2.5 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))] lg:pt-3 border-b border-brand-border flex items-center justify-between gap-2 sm:gap-3 bg-brand-cream/40 shrink-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    aria-label="Back to conversations"
                    className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-lg text-brand-ink hover:bg-brand-stone active:bg-brand-stone cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div
                    className="w-9 h-9 rounded-lg text-white font-display font-bold text-xs flex items-center justify-center shrink-0"
                    style={{ backgroundColor: activeThread.seller.avatarColor }}
                    aria-hidden="true"
                  >
                    {activeThread.seller.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/seller-profile/${activeThread.seller.id}`}
                      className="font-display font-bold text-sm text-brand-ink hover:text-brand-green truncate block"
                    >
                      {activeThread.seller.shopName}
                    </Link>
                    <p className="text-[11px] text-brand-muted flex items-center gap-1.5 truncate">
                      <span className="truncate">{activeThread.seller.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        <MapPin className="w-3 h-3 text-brand-green" aria-hidden="true" />
                        {activeThread.seller.location}
                      </span>
                      <span className="hidden sm:inline" aria-hidden="true">·</span>
                      <span className="hidden sm:inline shrink-0">
                        Joined {activeThread.seller.joinedYear}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        type: 'message',
                        id: activeThread.seller.id,
                        label: `Chat with ${activeThread.seller.shopName}`,
                      })
                    }
                    aria-label={`Report conversation with ${activeThread.seller.shopName}`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-danger text-xs font-semibold text-brand-danger transition-colors cursor-pointer"
                  >
                    <Flag className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Report</span>
                  </button>
                  <Link
                    to={`/seller-profile/${activeThread.seller.id}`}
                    ariaLabel={`View ${activeThread.seller.shopName} shop`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-xs font-semibold text-brand-ink transition-colors"
                  >
                    <Store className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-brand-green" aria-hidden="true" />
                    <span className="hidden sm:inline">View shop</span>
                  </Link>
                </div>
              </div>

              {/* Linked Item Context Strip */}
              {activeThread.contextProduct && (
                <div className="px-3 sm:px-4 py-2 border-b border-brand-border bg-brand-cream/70 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                  <Link
                    to={`/product/${activeThread.contextProduct.id}`}
                    className="flex items-center gap-2.5 min-w-0 flex-1 group"
                  >
                    <div className="w-11 aspect-[4/3] rounded-md overflow-hidden bg-brand-stone border border-brand-border shrink-0">
                      <ProductMedia
                        imageUrl={
                          activeThread.contextProduct.images?.[0] ||
                          activeThread.contextProduct.imageUrl
                        }
                        garmentArt={activeThread.contextProduct.garmentArt}
                        title={activeThread.contextProduct.title}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-ink group-hover:text-brand-green truncate">
                        {activeThread.contextProduct.title}
                      </p>
                      <p className="text-[11px] text-brand-muted tabular-nums truncate">
                        {formatCedi(activeThread.contextProduct.price)} · Size{' '}
                        {activeThread.contextProduct.size}
                        <span className="hidden sm:inline">
                          {' '}· {activeThread.contextProduct.condition}
                        </span>
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {activeThread.contextProduct.negotiable &&
                      activeThread.contextProduct.stock > 0 && (
                        <button
                          type="button"
                          onClick={() => openOfferModal(activeThread.contextProduct!.id)}
                          aria-label="Make offer on this item"
                          className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-green text-white text-xs font-semibold hover:bg-brand-green-dark transition-colors cursor-pointer"
                        >
                          <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            <span className="sm:hidden">Offer</span>
                            <span className="hidden sm:inline">Make offer</span>
                          </span>
                        </button>
                      )}
                    <Link
                      to={`/product/${activeThread.contextProduct.id}`}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
                    >
                      <span className="sm:hidden">Item</span>
                      <span className="hidden sm:inline">View item</span>
                    </Link>
                  </div>
                </div>
              )}

              {/* Safety Notice Bar */}
              <div className="px-3 sm:px-4 py-1.5 sm:py-2 border-b border-brand-border bg-brand-green-soft/45 flex items-center justify-between gap-2 text-[11px] text-brand-ink shrink-0">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
                  <span className="truncate sm:whitespace-normal">
                    Inspect before paying · Never share MoMo PINs or OTPs.
                  </span>
                </span>
                <Link
                  to="/dispute-resolution"
                  className="font-semibold text-brand-green hover:underline shrink-0 py-1"
                >
                  Safety →
                </Link>
              </div>

              {/* Messages Stream */}
              <div
                aria-live="polite"
                className="flex-1 min-h-0 px-3 sm:px-4 py-4 space-y-3 overflow-y-auto overscroll-contain bg-brand-cream/25"
              >
                {activeThread.messages.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <p className="text-sm font-semibold text-brand-ink">
                      Start chatting with {activeThread.seller.name}
                    </p>
                    <p className="text-xs text-brand-muted max-w-sm mx-auto">
                      Ask about measurements, condition details, or pickup in{' '}
                      {activeThread.seller.location}.
                    </p>
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const isBuyer = msg.sender === 'buyer';
                    const itemRef = msg.productId ? getProductById(msg.productId) : undefined;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isBuyer ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[78%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                            isBuyer
                              ? 'bg-brand-green text-white'
                              : 'bg-brand-surface border border-brand-border text-brand-ink'
                          }`}
                        >
                          {itemRef && (
                            <p
                              className={`text-[10px] font-semibold mb-1 ${
                                isBuyer ? 'text-white/80' : 'text-brand-green'
                              }`}
                            >
                              Re: {itemRef.title}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                        <span className="text-[10px] text-brand-muted mt-1 px-1 inline-flex items-center gap-1">
                          {isBuyer ? 'You' : msg.senderName} · {formatRelativeDate(msg.timestamp)}
                          {isBuyer && msg.deliveryState === 'sending' && (
                            <Clock className="w-3 h-3 text-brand-muted" aria-label="Sending" />
                          )}
                          {isBuyer && msg.deliveryState === 'sent' && (
                            <Check className="w-3 h-3 text-brand-muted" aria-label="Sent locally" />
                          )}
                          {isBuyer && (msg.deliveryState === 'delivered' || msg.deliveryState === 'read') && (
                            <CheckCheck
                              className={`w-3 h-3 ${
                                msg.deliveryState === 'read' ? 'text-brand-green' : 'text-brand-muted'
                              }`}
                              aria-label={msg.deliveryState === 'read' ? 'Read' : 'Delivered'}
                            />
                          )}
                          {isBuyer && msg.deliveryState === 'failed' && (
                            <AlertCircle className="w-3 h-3 text-brand-danger" aria-label="Failed to send" />
                          )}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Prompt Chips & Sticky Mobile Composer */}
              <div className="border-t border-brand-border bg-brand-surface p-2.5 sm:p-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:pb-3 space-y-2 shrink-0">
                <div
                  role="region"
                  aria-label="Quick reply suggestions"
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                >
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleQuickPrompt(prompt)}
                      className="min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green active:bg-brand-green-soft text-xs sm:text-[11px] font-medium text-brand-ink whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSend} className="flex items-center gap-2">
                  <input
                    ref={composerInputRef}
                    type="text"
                    enterKeyHint="send"
                    autoComplete="off"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeThread.seller.name}...`}
                    aria-label={`Message ${activeThread.seller.name}`}
                    className="flex-1 min-w-0 min-h-[44px] rounded-lg border border-brand-border bg-brand-cream px-3.5 py-2.5 text-base sm:text-sm text-brand-ink placeholder:text-brand-muted focus:outline-none focus:border-brand-green"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    aria-label="Send message"
                    className="min-w-[44px] min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}

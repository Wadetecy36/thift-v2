import {
  CartItem,
  Condition,
  ConsentState,
  NotificationPreferences,
  Offer,
  OfferEvent,
  Product,
} from '../types/marketplace';

export const CONDITION_VALUES: Condition[] = ['New', 'Slightly used', 'Used'];

export const CONDITION_DEFINITIONS: Record<Condition, string> = {
  New: 'Unused or brand new',
  'Slightly used': 'Previously owned, with minimal signs of wear',
  Used: 'Previously worn, with visible signs of use',
};

/**
 * Normalizes legacy uppercase condition labels cached in localStorage
 * ('NEW', 'SLIGHTLY USED', 'USED') to the unified display taxonomy.
 */
export function normalizeCondition(value?: string): Condition {
  const cleaned = (value || '').trim().toLowerCase();
  if (cleaned === 'new') return 'New';
  if (cleaned === 'slightly used' || cleaned === 'slightly_used') return 'Slightly used';
  return 'Used';
}

export function isProductAvailable(product?: Product): boolean {
  return Boolean(product && product.active !== false && product.stock > 0);
}

export function isProductReservedForAnotherBuyer(
  productId: string,
  buyerId: string,
  products: Product[],
  offers: Offer[]
): boolean {
  const product = products.find((p) => p.id === productId);
  if (!product || product.stock > 1) return false;
  return offers.some(
    (o) =>
      o.productId === productId &&
      o.status === 'Accepted' &&
      !o.consumedByOrderRef &&
      o.buyerId !== buyerId
  );
}

export function getActiveAcceptedOfferForBuyer(
  productId: string,
  buyerId: string,
  offers: Offer[]
): Offer | undefined {
  return offers.find(
    (o) =>
      o.productId === productId &&
      o.buyerId === buyerId &&
      o.status === 'Accepted' &&
      !o.consumedByOrderRef &&
      o.agreedPrice !== undefined
  );
}

export function hasOpenBuyerNegotiation(
  productId: string,
  buyerId: string,
  offers: Offer[]
): boolean {
  return offers.some(
    (o) =>
      o.productId === productId &&
      o.buyerId === buyerId &&
      (o.status === 'Pending' ||
        o.status === 'Countered' ||
        (o.status === 'Accepted' && !o.consumedByOrderRef))
  );
}

export interface OfferTurnDescriptor {
  isOpen: boolean;
  buyerCanAct: boolean;
  sellerCanAct: boolean;
  activeActorTurn: 'buyer' | 'seller' | null;
  buyerLabel: string;
  sellerLabel: string;
}

export function getOfferTurnDescriptor(
  offer: Pick<Offer, 'status' | 'lastActionBy' | 'history' | 'consumedByOrderRef'>
): OfferTurnDescriptor {
  const hasCounterHistory = offer.history.some((ev) => ev.action === 'countered');

  if (offer.status === 'Pending') {
    const sellerCanAct = offer.lastActionBy === 'buyer';
    return {
      isOpen: true,
      buyerCanAct: !sellerCanAct,
      sellerCanAct,
      activeActorTurn: sellerCanAct ? 'seller' : 'buyer',
      buyerLabel: hasCounterHistory
        ? 'Counteroffer sent — waiting for seller response'
        : 'Waiting for seller response',
      sellerLabel: hasCounterHistory
        ? 'Your turn — buyer sent a counteroffer'
        : 'Your turn — new buyer offer',
    };
  }

  if (offer.status === 'Countered') {
    const buyerCanAct = offer.lastActionBy === 'seller';
    return {
      isOpen: true,
      buyerCanAct,
      sellerCanAct: !buyerCanAct,
      activeActorTurn: buyerCanAct ? 'buyer' : 'seller',
      buyerLabel: buyerCanAct
        ? 'Your turn — seller sent a counteroffer'
        : 'Waiting for seller response',
      sellerLabel: buyerCanAct
        ? 'Counteroffer sent — waiting for buyer response'
        : 'Your turn — buyer sent a counteroffer',
    };
  }

  if (offer.status === 'Accepted') {
    return {
      isOpen: false,
      buyerCanAct: !offer.consumedByOrderRef,
      sellerCanAct: false,
      activeActorTurn: offer.consumedByOrderRef ? null : 'buyer',
      buyerLabel: offer.consumedByOrderRef
        ? 'Order placed at agreed price'
        : 'Accepted — ready for COD checkout',
      sellerLabel: offer.consumedByOrderRef
        ? 'Order placed at agreed price'
        : 'Accepted — awaiting buyer checkout',
    };
  }

  if (offer.status === 'Rejected') {
    const buyerDeclinedCounter = offer.lastActionBy === 'buyer';
    return {
      isOpen: false,
      buyerCanAct: false,
      sellerCanAct: false,
      activeActorTurn: null,
      buyerLabel: buyerDeclinedCounter
        ? 'You declined the seller counteroffer'
        : 'Seller declined this offer',
      sellerLabel: buyerDeclinedCounter
        ? 'Buyer declined your counteroffer'
        : 'You declined this offer',
    };
  }

  if (offer.status === 'Withdrawn') {
    return {
      isOpen: false,
      buyerCanAct: false,
      sellerCanAct: false,
      activeActorTurn: null,
      buyerLabel: 'Offer withdrawn by you',
      sellerLabel: 'Offer withdrawn by buyer',
    };
  }

  return {
    isOpen: false,
    buyerCanAct: false,
    sellerCanAct: false,
    activeActorTurn: null,
    buyerLabel: 'Offer closed — item no longer available',
    sellerLabel: 'Offer closed — item no longer available',
  };
}

export interface RuleResult<T = undefined> {
  ok: boolean;
  reason?: string;
  value?: T;
}

export function createOfferDecision(params: {
  product?: Product;
  offers: Offer[];
  buyerId: string;
  buyerName: string;
  amount: number;
  message?: string;
  now?: string;
}): RuleResult<Offer> {
  const { product, offers, buyerId, buyerName, amount, message } = params;
  const now = params.now || new Date().toISOString();

  if (!isProductAvailable(product) || !product) {
    return { ok: false, reason: 'This listing is no longer available.' };
  }
  if (!product.negotiable) {
    return { ok: false, reason: 'This item has a fixed asking price.' };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'Enter a valid offer amount greater than GH₵ 0.' };
  }
  if (isProductReservedForAnotherBuyer(product.id, buyerId, [product], offers)) {
    return { ok: false, reason: 'Another offer has already been accepted on this single-stock item.' };
  }
  if (hasOpenBuyerNegotiation(product.id, buyerId, offers)) {
    return { ok: false, reason: 'You already have an active negotiation on this listing.' };
  }

  const roundedAmount = Math.round(amount);
  const newOffer: Offer = {
    id: `offer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    buyerId,
    buyerName,
    sellerId: product.sellerId,
    askingPrice: product.price,
    currentProposedPrice: roundedAmount,
    status: 'Pending',
    lastActionBy: 'buyer',
    createdAt: now,
    updatedAt: now,
    history: [
      {
        id: `ev-${Date.now()}`,
        actor: 'buyer',
        action: 'offered',
        amount: roundedAmount,
        message: message?.trim() || undefined,
        timestamp: now,
      },
    ],
  };

  return { ok: true, value: newOffer };
}

export function expireCompetingOffers(
  list: Offer[],
  acceptedOffer: Offer,
  products: Product[],
  now: string
): Offer[] {
  const product = products.find((p) => p.id === acceptedOffer.productId);
  if (!product || product.stock > 1) return list;

  return list.map((o) => {
    if (
      o.id !== acceptedOffer.id &&
      o.productId === acceptedOffer.productId &&
      (o.status === 'Pending' || o.status === 'Countered')
    ) {
      const expEvent: OfferEvent = {
        id: `ev-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor: 'seller',
        action: 'expired',
        amount: o.currentProposedPrice,
        message: 'Item reserved under another accepted offer.',
        timestamp: now,
      };
      return {
        ...o,
        status: 'Expired',
        updatedAt: now,
        history: [...o.history, expEvent],
      };
    }
    return o;
  });
}

export function acceptOfferDecision(params: {
  offerId: string;
  actor: 'seller' | 'buyer';
  offers: Offer[];
  products: Product[];
  message?: string;
  now?: string;
}): RuleResult<{ offers: Offer[]; acceptedOffer: Offer }> {
  const { offerId, actor, offers, products, message } = params;
  const now = params.now || new Date().toISOString();
  const target = offers.find((o) => o.id === offerId);

  if (!target) {
    return { ok: false, reason: 'Negotiation could not be found.' };
  }

  if (actor === 'seller') {
    if (target.status !== 'Pending' && target.status !== 'Countered') {
      return { ok: false, reason: 'This offer can no longer be accepted.' };
    }
  } else {
    if (target.status !== 'Countered' || target.lastActionBy !== 'seller') {
      return { ok: false, reason: 'No active seller counteroffer to accept.' };
    }
  }

  const product = products.find((p) => p.id === target.productId);
  if (!isProductAvailable(product) || !product) {
    return { ok: false, reason: 'Cannot accept offer: item is out of stock.' };
  }

  if (!product.negotiable) {
    return { ok: false, reason: 'This listing was switched to a fixed asking price.' };
  }

  const alreadyAcceptedOther =
    product.stock <= 1 &&
    offers.some(
      (o) =>
        o.id !== offerId &&
        o.productId === target.productId &&
        o.status === 'Accepted' &&
        !o.consumedByOrderRef
    );

  if (alreadyAcceptedOther) {
    return { ok: false, reason: 'An accepted offer is already active on this single-stock item.' };
  }

  const ev: OfferEvent = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    action: 'accepted',
    amount: target.currentProposedPrice,
    message:
      message?.trim() ||
      (actor === 'seller'
        ? 'Offer accepted. Proceed to checkout at the agreed price.'
        : 'Counteroffer accepted by buyer.'),
    timestamp: now,
  };

  let acceptedOffer: Offer = target;
  const updated = offers.map((o) => {
    if (o.id !== offerId) return o;
    acceptedOffer = {
      ...o,
      status: 'Accepted',
      agreedPrice: o.currentProposedPrice,
      lastActionBy: actor,
      updatedAt: now,
      history: [...o.history, ev],
    };
    return acceptedOffer;
  });

  return {
    ok: true,
    value: {
      offers: expireCompetingOffers(updated, acceptedOffer, products, now),
      acceptedOffer,
    },
  };
}

export function validateCartBeforeCheckout(params: {
  cart: CartItem[];
  products: Product[];
  offers: Offer[];
  buyerId: string;
}): RuleResult {
  const { cart, products, offers, buyerId } = params;
  if (cart.length === 0) {
    return { ok: false, reason: 'Your cart is empty.' };
  }

  for (const c of cart) {
    const p = products.find((prod) => prod.id === c.productId);
    if (!p || p.stock < c.quantity || p.active === false) {
      return {
        ok: false,
        reason: `"${p?.title || 'An item'}" is no longer available in the requested quantity.`,
      };
    }

    if (isProductReservedForAnotherBuyer(p.id, buyerId, products, offers)) {
      return {
        ok: false,
        reason: `"${p.title}" is currently reserved under another buyer's accepted offer.`,
      };
    }

    if (c.offerId) {
      const offer = offers.find((o) => o.id === c.offerId);
      if (
        !offer ||
        offer.buyerId !== buyerId ||
        offer.status !== 'Accepted' ||
        offer.consumedByOrderRef
      ) {
        return {
          ok: false,
          reason: `Agreed offer for "${p.title}" is no longer valid.`,
        };
      }
    }
  }

  return { ok: true };
}

export const CONSENT_VERSION = 1;

export const DEFAULT_CONSENT_STATE: ConsentState = {
  version: CONSENT_VERSION,
  decided: false,
  updatedAt: null,
  categories: {
    necessary: true,
    functional: false,
    analytics: false,
    marketing: false,
  },
};

export function normalizeConsentState(raw: unknown): ConsentState {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONSENT_STATE;
  const candidate = raw as Partial<ConsentState>;
  const cats = candidate.categories as Partial<ConsentState['categories']> | undefined;
  return {
    version: typeof candidate.version === 'number' ? candidate.version : CONSENT_VERSION,
    decided: Boolean(candidate.decided),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : null,
    categories: {
      necessary: true,
      functional: Boolean(cats?.functional),
      analytics: Boolean(cats?.analytics),
      marketing: Boolean(cats?.marketing),
    },
  };
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  essentialTransactions: true,
  offerUpdates: true,
  orderUpdates: true,
  marketingEmails: false,
};

export function normalizeNotificationPreferences(raw: unknown): NotificationPreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_NOTIFICATION_PREFERENCES;
  const candidate = raw as Partial<NotificationPreferences>;
  return {
    essentialTransactions: true,
    offerUpdates: candidate.offerUpdates !== undefined ? Boolean(candidate.offerUpdates) : true,
    orderUpdates: candidate.orderUpdates !== undefined ? Boolean(candidate.orderUpdates) : true,
    marketingEmails: Boolean(candidate.marketingEmails),
  };
}

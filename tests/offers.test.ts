import assert from 'node:assert/strict';
import test from 'node:test';
import { getOfferTurnDescriptor } from '../src/lib/marketplaceRules';
import type {
  RealtimeChannelLike,
  RealtimeClientLike,
} from '../src/lib/supabase/notifications';
import {
  createOffersService,
  createRealtimeOffersSubscriber,
  mapDbOfferToOffer,
  removeOfferItem,
  upsertOfferItem,
  validateOfferAmountGhs,
  validateOfferMessage,
  type DbOfferEventRow,
  type DbOfferRow,
  type DbOfferWithEvents,
  type OffersBackend,
} from '../src/lib/supabase/offers';

const LISTING_ID = '20000000-0000-0000-0000-000000000001';
const OFFER_ID = '30000000-0000-0000-0000-000000000001';
const OFFER_ID_2 = '30000000-0000-0000-0000-000000000002';

function makeDbOffer(overrides: Partial<DbOfferRow> = {}): DbOfferRow {
  return {
    id: OFFER_ID,
    listing_id: LISTING_ID,
    listing_title: 'Vintage Levi Denim Jacket',
    buyer_uid: 'buyer-uid-1',
    buyer_name: 'Kofi Mensah',
    seller_uid: 'seller-uid-1',
    asking_price_pesewas: 22000,
    current_proposed_price_pesewas: 18550,
    agreed_price_pesewas: null,
    status: 'Pending',
    last_action_by: 'buyer',
    consumed_by_order_id: null,
    consumed_by_order_ref: null,
    created_at: '2026-12-17T10:00:00.000Z',
    updated_at: '2026-12-17T10:00:00.000Z',
    ...overrides,
  };
}

function makeDbEvent(overrides: Partial<DbOfferEventRow> = {}): DbOfferEventRow {
  return {
    id: '40000000-0000-0000-0000-000000000001',
    offer_id: OFFER_ID,
    actor: 'buyer',
    actor_uid: 'buyer-uid-1',
    action: 'offered',
    amount_pesewas: 18550,
    message: 'Can pick up in Osu',
    created_at: '2026-12-17T10:00:00.000Z',
    ...overrides,
  };
}

test('validateOfferAmountGhs parses integer pesewas without float drift and rejects invalid amounts', () => {
  assert.equal(validateOfferAmountGhs(185.5), 18550);
  assert.equal(validateOfferAmountGhs('19.99'), 1999);
  assert.throws(() => validateOfferAmountGhs(0), /greater than GH₵ 0/);
  assert.throws(() => validateOfferAmountGhs(-50), /greater than GH₵ 0/);
  assert.throws(() => validateOfferAmountGhs(Number.NaN), /greater than GH₵ 0/);
  assert.throws(() => validateOfferAmountGhs('12.345'), /up to 2 decimal places/);
});

test('validateOfferMessage trims whitespace and enforces 500-char limit', () => {
  assert.equal(validateOfferMessage('   '), undefined);
  assert.equal(validateOfferMessage('  Can pick up today  '), 'Can pick up today');
  assert.throws(() => validateOfferMessage('a'.repeat(501)), /500 characters or fewer/);
});

test('mapDbOfferToOffer converts pesewas, optional order ref, and chronologically ordered events', () => {
  const row = makeDbOffer({
    status: 'Accepted',
    agreed_price_pesewas: 19000,
    current_proposed_price_pesewas: 19000,
    last_action_by: 'seller',
    consumed_by_order_id: '50000000-0000-0000-0000-000000000001',
    consumed_by_order_ref: 'THR-20261217-ABCDEF1234567890',
  });
  const laterEvent = makeDbEvent({
    id: '40000000-0000-0000-0000-000000000002',
    actor: 'seller',
    actor_uid: 'seller-uid-1',
    action: 'accepted',
    amount_pesewas: 19000,
    message: null,
    created_at: '2026-12-17T10:05:00.000Z',
  });
  const earlierEvent = makeDbEvent();

  const mapped = mapDbOfferToOffer(row, [laterEvent, earlierEvent]);
  assert.equal(mapped.productId, LISTING_ID);
  assert.equal(mapped.productTitle, 'Vintage Levi Denim Jacket');
  assert.equal(mapped.askingPrice, 220);
  assert.equal(mapped.agreedPrice, 190);
  assert.equal(mapped.consumedByOrderRef, 'THR-20261217-ABCDEF1234567890');
  assert.deepEqual(
    mapped.history.map((h) => h.action),
    ['offered', 'accepted']
  );
  assert.equal(mapped.history[1]?.message, undefined);
});

test('createOffersService enforces sign-in, passes pesewa amounts to backend, hydrates single offers, and enforces participant isolation', async () => {
  let signedInUid: string | null = null;
  const recordedCalls: string[] = [];
  let currentOffer: DbOfferWithEvents = {
    ...makeDbOffer(),
    offer_events: [makeDbEvent()],
  };

  const backend: OffersBackend = {
    async listUserOffers(uid) {
      recordedCalls.push(`listUserOffers:${uid}`);
      return [currentOffer];
    },
    async fetchOfferWithEvents(offerId) {
      recordedCalls.push(`fetchOfferWithEvents:${offerId}`);
      return offerId === currentOffer.id ? currentOffer : null;
    },
    async listReservedListingIds() {
      return [LISTING_ID, 'not-a-uuid'];
    },
    async createOffer(input) {
      recordedCalls.push(`createOffer:${input.listingId}:${input.amountPesewas}:${input.message ?? ''}`);
      currentOffer = {
        ...makeDbOffer({ current_proposed_price_pesewas: input.amountPesewas }),
        offer_events: [
          makeDbEvent({ amount_pesewas: input.amountPesewas, message: input.message ?? null }),
        ],
      };
      return currentOffer;
    },
    async counterOffer(input) {
      recordedCalls.push(`counterOffer:${input.offerId}:${input.amountPesewas}`);
      currentOffer = {
        ...currentOffer,
        status: 'Countered',
        current_proposed_price_pesewas: input.amountPesewas,
        last_action_by: 'seller',
        updated_at: '2026-12-17T10:02:00.000Z',
        offer_events: [
          ...(currentOffer.offer_events ?? []),
          makeDbEvent({
            id: '40000000-0000-0000-0000-000000000002',
            actor: 'seller',
            action: 'countered',
            amount_pesewas: input.amountPesewas,
            created_at: '2026-12-17T10:02:00.000Z',
          }),
        ],
      };
      return currentOffer;
    },
    async acceptOffer(input) {
      recordedCalls.push(`acceptOffer:${input.offerId}`);
      currentOffer = {
        ...currentOffer,
        status: 'Accepted',
        agreed_price_pesewas: currentOffer.current_proposed_price_pesewas,
        last_action_by: 'buyer',
        offer_events: [
          ...(currentOffer.offer_events ?? []),
          makeDbEvent({
            id: '40000000-0000-0000-0000-000000000003',
            actor: 'buyer',
            action: 'accepted',
            amount_pesewas: currentOffer.current_proposed_price_pesewas,
            created_at: '2026-12-17T10:03:00.000Z',
          }),
        ],
      };
      return currentOffer;
    },
    async closeOffer(input) {
      recordedCalls.push(`closeOffer:${input.offerId}:${input.action}`);
      currentOffer = {
        ...currentOffer,
        status: input.action === 'withdraw' ? 'Withdrawn' : 'Rejected',
      };
      return currentOffer;
    },
  };

  const service = createOffersService({
    getCurrentUser: () => (signedInUid ? { uid: signedInUid } : null),
    backend,
  });

  await assert.rejects(() => service.fetchUserOffers(), /Sign in with your THRIFTED account/);
  await assert.rejects(() => service.fetchOfferById(OFFER_ID), /Sign in with your THRIFTED account/);
  await assert.rejects(
    () => service.createListingOffer(LISTING_ID, 185.5),
    /Sign in with your THRIFTED account/
  );
  assert.deepEqual(await service.fetchReservedListingIds(), [LISTING_ID]);

  signedInUid = 'buyer-uid-1';
  await assert.rejects(
    () => service.createListingOffer('local-prod-id', 185.5),
    /not linked to a live marketplace record/
  );

  const created = await service.createListingOffer(LISTING_ID, 185.5, '  Pickup today? ');
  assert.equal(created.id, OFFER_ID);
  assert.equal(created.history.length, 1);
  assert.ok(recordedCalls.includes(`createOffer:${LISTING_ID}:18550:Pickup today?`));

  const countered = await service.counterListingOffer(OFFER_ID, 200, 'Meet halfway');
  assert.equal(countered.status, 'Countered');
  assert.equal(countered.history.length, 2);
  assert.ok(recordedCalls.includes(`counterOffer:${OFFER_ID}:20000`));

  // Single-offer refresh returns fresh hydrated counteroffer for participant
  const fetchedSingle = await service.fetchOfferById(OFFER_ID);
  assert.equal(fetchedSingle?.status, 'Countered');
  assert.equal(fetchedSingle?.currentProposedPrice, 200);
  assert.equal(await service.fetchOfferById('invalid-id'), null);

  // Unrelated account cannot hydrate participant-restricted offer
  signedInUid = 'unrelated-uid-9';
  assert.equal(await service.fetchOfferById(OFFER_ID), null);

  signedInUid = 'buyer-uid-1';
  const accepted = await service.acceptListingOffer(OFFER_ID);
  assert.equal(accepted.agreedPrice, 200);
  assert.equal(accepted.history.length, 3);
  assert.ok(recordedCalls.includes(`acceptOffer:${OFFER_ID}`));

  const closed = await service.closeListingOffer(OFFER_ID, 'withdraw');
  assert.equal(closed.status, 'Withdrawn');
  assert.ok(recordedCalls.includes(`closeOffer:${OFFER_ID}:withdraw`));
});

test('upsertOfferItem and removeOfferItem maintain sorted deduplicated offers', () => {
  const older = mapDbOfferToOffer(
    makeDbOffer({ id: OFFER_ID, updated_at: '2026-12-17T10:00:00.000Z' }),
    [makeDbEvent()]
  );
  const newer = mapDbOfferToOffer(
    makeDbOffer({
      id: OFFER_ID_2,
      updated_at: '2026-12-17T11:00:00.000Z',
      status: 'Countered',
      last_action_by: 'seller',
    }),
    []
  );

  let state = upsertOfferItem([], older);
  state = upsertOfferItem(state, newer);
  assert.deepEqual(
    state.map((o) => o.id),
    [OFFER_ID_2, OFFER_ID]
  );

  // Counteroffer update moves OFFER_ID to the top and replaces stale Pending copy
  const updatedOlder = mapDbOfferToOffer(
    makeDbOffer({
      id: OFFER_ID,
      status: 'Countered',
      last_action_by: 'seller',
      current_proposed_price_pesewas: 20500,
      updated_at: '2026-12-17T12:00:00.000Z',
    }),
    []
  );
  state = upsertOfferItem(state, updatedOlder);
  assert.equal(state.length, 2);
  assert.equal(state[0]?.id, OFFER_ID);
  assert.equal(state[0]?.status, 'Countered');
  assert.equal(state[0]?.currentProposedPrice, 205);

  state = removeOfferItem(state, OFFER_ID_2);
  assert.deepEqual(
    state.map((o) => o.id),
    [OFFER_ID]
  );
});

test('createRealtimeOffersSubscriber scopes offers/offer_events, delivers counteroffer sync, and cleans up on account switch', async () => {
  type PgCallback = (payload: {
    eventType: string;
    new?: Record<string, unknown>;
    old?: Record<string, unknown>;
  }) => void;
  type StatusCallback = (status: string, err?: Error) => void;

  const authTokens: Array<string | null> = [];
  const subscribedSubscriptions: Array<{ table: string; filter?: string; cb: PgCallback }> = [];
  const removedChannels: RealtimeChannelLike[] = [];
  const callbacks: { status: StatusCallback | null } = { status: null };

  const mockChannel: RealtimeChannelLike = {
    on(_type, filter, cb) {
      subscribedSubscriptions.push({
        table: filter.table,
        filter: filter.filter,
        cb,
      });
      return mockChannel;
    },
    subscribe(cb) {
      callbacks.status = cb ?? null;
      cb?.('SUBSCRIBED');
      return mockChannel;
    },
  };

  const mockClient: RealtimeClientLike = {
    realtime: {
      setAuth(token) {
        authTokens.push(token);
      },
    },
    channel() {
      return mockChannel;
    },
    removeChannel(channel) {
      removedChannels.push(channel);
    },
  };

  const subscribe = createRealtimeOffersSubscriber(mockClient);
  const changedOffers: Array<{ offerId: string; eventType: string }> = [];
  const eventInserts: Array<{ offerId: string; action: string; amount: number }> = [];
  const statuses: string[] = [];

  const cleanup = subscribe({
    uid: 'buyer-uid-1',
    getIdToken: async () => 'firebase-token-buyer-1',
    onOfferChange: (offerId, eventType) => changedOffers.push({ offerId, eventType }),
    onOfferEventInsert: (offerId, event) =>
      eventInserts.push({ offerId, action: event.action, amount: event.amount }),
    onStatusChange: (status) => statuses.push(status),
  });

  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.deepEqual(authTokens, ['firebase-token-buyer-1']);
  assert.deepEqual(
    subscribedSubscriptions.map((s) => `${s.table}:${s.filter ?? '*'}`),
    [
      'offers:buyer_uid=eq.buyer-uid-1',
      'offers:seller_uid=eq.buyer-uid-1',
      'offer_events:*',
    ]
  );
  assert.deepEqual(statuses, ['SUBSCRIBED']);

  const buyerFilterCb = subscribedSubscriptions[0]!.cb;
  const offerEventsCb = subscribedSubscriptions[2]!.cb;

  // Seller sends a counteroffer -> buyer receives UPDATE and offer_events INSERT
  buyerFilterCb({
    eventType: 'UPDATE',
    new: makeDbOffer({
      id: OFFER_ID,
      buyer_uid: 'buyer-uid-1',
      status: 'Countered',
      last_action_by: 'seller',
      current_proposed_price_pesewas: 20000,
    }),
  });

  // Cross-user row must be ignored even if delivered
  buyerFilterCb({
    eventType: 'UPDATE',
    new: makeDbOffer({
      id: OFFER_ID_2,
      buyer_uid: 'other-buyer',
      seller_uid: 'other-seller',
    }),
  });

  offerEventsCb({
    eventType: 'INSERT',
    new: makeDbEvent({
      offer_id: OFFER_ID,
      actor: 'seller',
      action: 'countered',
      amount_pesewas: 20000,
    }),
  });

  assert.deepEqual(changedOffers, [{ offerId: OFFER_ID, eventType: 'UPDATE' }]);
  assert.deepEqual(eventInserts, [{ offerId: OFFER_ID, action: 'countered', amount: 200 }]);

  // Cleanup on logout / account switch ignores subsequent events
  await cleanup();
  assert.equal(removedChannels.length, 1);

  buyerFilterCb({
    eventType: 'UPDATE',
    new: makeDbOffer({ id: OFFER_ID, buyer_uid: 'buyer-uid-1' }),
  });
  callbacks.status?.('CLOSED');

  assert.equal(changedOffers.length, 1);
  assert.deepEqual(statuses, ['SUBSCRIBED']);
});

test('getOfferTurnDescriptor tracks pending, counteroffer, acceptance, rejection, withdrawal, and expiration turns', () => {
  const initialPending = mapDbOfferToOffer(
    makeDbOffer({ status: 'Pending', last_action_by: 'buyer' }),
    [makeDbEvent({ action: 'offered' })]
  );
  const t1 = getOfferTurnDescriptor(initialPending);
  assert.equal(t1.isOpen, true);
  assert.equal(t1.sellerCanAct, true);
  assert.equal(t1.buyerCanAct, false);
  assert.match(t1.buyerLabel, /Waiting for seller/);
  assert.match(t1.sellerLabel, /new buyer offer/);

  // Seller counters -> Countered, buyer's turn, never marked rejected
  const sellerCountered = mapDbOfferToOffer(
    makeDbOffer({ status: 'Countered', last_action_by: 'seller' }),
    [
      makeDbEvent({ action: 'offered', actor: 'buyer' }),
      makeDbEvent({
        id: '40000000-0000-0000-0000-000000000002',
        action: 'countered',
        actor: 'seller',
        created_at: '2026-12-17T10:02:00.000Z',
      }),
    ]
  );
  const t2 = getOfferTurnDescriptor(sellerCountered);
  assert.equal(t2.isOpen, true);
  assert.equal(t2.buyerCanAct, true);
  assert.equal(t2.sellerCanAct, false);
  assert.match(t2.buyerLabel, /Your turn.*counteroffer/i);
  assert.match(t2.sellerLabel, /waiting for buyer/i);

  // Buyer counters back -> Pending, seller's turn
  const buyerCountered = mapDbOfferToOffer(
    makeDbOffer({ status: 'Pending', last_action_by: 'buyer' }),
    [
      makeDbEvent({ action: 'offered', actor: 'buyer' }),
      makeDbEvent({
        id: '40000000-0000-0000-0000-000000000002',
        action: 'countered',
        actor: 'seller',
        created_at: '2026-12-17T10:02:00.000Z',
      }),
      makeDbEvent({
        id: '40000000-0000-0000-0000-000000000003',
        action: 'countered',
        actor: 'buyer',
        created_at: '2026-12-17T10:04:00.000Z',
      }),
    ]
  );
  const t3 = getOfferTurnDescriptor(buyerCountered);
  assert.equal(t3.isOpen, true);
  assert.equal(t3.sellerCanAct, true);
  assert.equal(t3.buyerCanAct, false);
  assert.match(t3.buyerLabel, /Counteroffer sent/);
  assert.match(t3.sellerLabel, /buyer sent a counteroffer/i);

  // Counteroffer rejected by buyer vs initial offer rejected by seller
  const buyerDeclinedCounter = getOfferTurnDescriptor(
    mapDbOfferToOffer(makeDbOffer({ status: 'Rejected', last_action_by: 'buyer' }), [])
  );
  assert.equal(buyerDeclinedCounter.isOpen, false);
  assert.match(buyerDeclinedCounter.buyerLabel, /declined the seller counteroffer/i);
  assert.match(buyerDeclinedCounter.sellerLabel, /Buyer declined your counteroffer/i);

  const sellerDeclined = getOfferTurnDescriptor(
    mapDbOfferToOffer(makeDbOffer({ status: 'Rejected', last_action_by: 'seller' }), [])
  );
  assert.match(sellerDeclined.buyerLabel, /Seller declined this offer/i);

  const acceptedReady = getOfferTurnDescriptor(
    mapDbOfferToOffer(
      makeDbOffer({ status: 'Accepted', last_action_by: 'buyer', agreed_price_pesewas: 20000 }),
      []
    )
  );
  assert.equal(acceptedReady.buyerCanAct, true);
  assert.match(acceptedReady.buyerLabel, /COD checkout/);

  const withdrawn = getOfferTurnDescriptor(
    mapDbOfferToOffer(makeDbOffer({ status: 'Withdrawn', last_action_by: 'buyer' }), [])
  );
  assert.equal(withdrawn.isOpen, false);
  assert.match(withdrawn.sellerLabel, /withdrawn by buyer/i);

  const expired = getOfferTurnDescriptor(
    mapDbOfferToOffer(makeDbOffer({ status: 'Expired', last_action_by: 'seller' }), [])
  );
  assert.equal(expired.isOpen, false);
  assert.match(expired.buyerLabel, /no longer available/i);
});


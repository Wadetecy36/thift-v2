import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createOffersService,
  mapDbOfferToOffer,
  validateOfferAmountGhs,
  validateOfferMessage,
  type DbOfferEventRow,
  type DbOfferRow,
  type DbOfferWithEvents,
  type OffersBackend,
} from '../src/lib/supabase/offers';

const LISTING_ID = '20000000-0000-0000-0000-000000000001';
const OFFER_ID = '30000000-0000-0000-0000-000000000001';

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

test('createOffersService enforces sign-in, passes pesewa amounts to backend, and hydrates events', async () => {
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
      return currentOffer;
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

  const accepted = await service.acceptListingOffer(OFFER_ID);
  assert.equal(accepted.agreedPrice, 200);
  assert.equal(accepted.history.length, 3);
  assert.ok(recordedCalls.includes(`acceptOffer:${OFFER_ID}`));

  const closed = await service.closeListingOffer(OFFER_ID, 'withdraw');
  assert.equal(closed.status, 'Withdrawn');
  assert.ok(recordedCalls.includes(`closeOffer:${OFFER_ID}:withdraw`));
});

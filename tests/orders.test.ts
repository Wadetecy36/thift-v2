import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCodOrderItems } from '../src/lib/supabase/orders';

const LISTING_ID = '20000000-0000-0000-0000-000000000001';
const OFFER_ID = '30000000-0000-0000-0000-000000000001';

test('checkout payload converts displayed GHS prices to integer pesewas', () => {
  assert.deepEqual(
    buildCodOrderItems([
      { listingId: LISTING_ID, quantity: 2, unitPriceGhs: 19.99 },
    ]),
    [
      {
        listing_id: LISTING_ID,
        quantity: 2,
        expected_unit_price_pesewas: 1999,
      },
    ]
  );
});

test('checkout payload includes validated offer_id and agreed pesewa price for accepted offers', () => {
  assert.deepEqual(
    buildCodOrderItems([
      {
        listingId: LISTING_ID,
        quantity: 1,
        unitPriceGhs: 19.99,
        offerId: OFFER_ID,
        agreedPrice: 15.5,
      },
    ]),
    [
      {
        listing_id: LISTING_ID,
        quantity: 1,
        expected_unit_price_pesewas: 1550,
        offer_id: OFFER_ID,
      },
    ]
  );
});

test('checkout rejects malformed or mismatched offer-priced items', () => {
  assert.throws(
    () =>
      buildCodOrderItems([
        {
          listingId: LISTING_ID,
          quantity: 1,
          unitPriceGhs: 19.99,
          offerId: 'local-offer-id',
          agreedPrice: 15,
        },
      ]),
    /not linked to a live negotiation/
  );
  assert.throws(
    () =>
      buildCodOrderItems([
        {
          listingId: LISTING_ID,
          quantity: 1,
          unitPriceGhs: 19.99,
          agreedPrice: 15,
        },
      ]),
    /missing its accepted offer reference/
  );
  assert.throws(
    () =>
      buildCodOrderItems([
        {
          listingId: LISTING_ID,
          quantity: 2,
          unitPriceGhs: 19.99,
          offerId: OFFER_ID,
          agreedPrice: 15,
        },
      ]),
    /applies to 1 unit/
  );
});

test('checkout payload rejects invalid quantities, prices and duplicate listings', () => {
  assert.throws(
    () => buildCodOrderItems([{ listingId: LISTING_ID, quantity: 0, unitPriceGhs: 10 }]),
    /invalid quantity or price/
  );
  assert.throws(
    () => buildCodOrderItems([{ listingId: LISTING_ID, quantity: 1, unitPriceGhs: 10.001 }]),
    /invalid quantity or price/
  );
  assert.throws(
    () =>
      buildCodOrderItems([
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 10 },
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 10 },
      ]),
    /only appear once/
  );
});

test('checkout payload allows distinct sizes of the same listing while rejecting duplicate sizes or offers', () => {
  assert.deepEqual(
    buildCodOrderItems([
      { listingId: LISTING_ID, quantity: 2, unitPriceGhs: 120, selectedSize: 'M' },
      { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 120, selectedSize: 'L' },
    ]),
    [
      {
        listing_id: LISTING_ID,
        quantity: 2,
        expected_unit_price_pesewas: 12000,
        selected_size: 'M',
      },
      {
        listing_id: LISTING_ID,
        quantity: 1,
        expected_unit_price_pesewas: 12000,
        selected_size: 'L',
      },
    ]
  );

  assert.throws(
    () =>
      buildCodOrderItems([
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 120, selectedSize: 'M' },
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 120, selectedSize: 'm' },
      ]),
    /listing and size combination can only appear once/
  );

  assert.throws(
    () =>
      buildCodOrderItems([
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 120, selectedSize: 'M', offerId: OFFER_ID, agreedPrice: 100 },
        { listingId: LISTING_ID, quantity: 1, unitPriceGhs: 120, selectedSize: 'L', offerId: OFFER_ID, agreedPrice: 100 },
      ]),
    /accepted offer can only appear once/
  );
});

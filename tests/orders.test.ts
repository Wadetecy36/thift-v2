import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCodOrderItems } from '../src/lib/supabase/orders';

const LISTING_ID = '20000000-0000-0000-0000-000000000001';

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

test('checkout rejects local offer prices because no production offer model exists', () => {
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
    /accepted offer is not available/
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

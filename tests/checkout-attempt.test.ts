import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CheckoutAttemptMismatchError,
  clearCheckoutAttempt,
  fingerprintCheckoutRequest,
  getOrCreateCheckoutAttempt,
  saveNewCheckoutAttempt,
  type CheckoutAttemptStorage,
} from '../src/lib/checkoutAttempt';
import { getLocalSupabaseDatabaseConnection } from '../scripts/localSupabaseDatabase';

class MemoryStorage implements CheckoutAttemptStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

function request(overrides: Partial<Parameters<typeof fingerprintCheckoutRequest>[0]> = {}) {
  return {
    customerName: 'Ama Mensah',
    phone: '024 123 4567',
    deliveryLocation: 'Accra',
    deliveryAddress: '12 Market Road',
    deliveryInstructions: 'Call at the gate',
    items: [{ listingId: 'listing-a', quantity: 1, unitPricePesewas: 12500 }],
    ...overrides,
  };
}

test('checkout attempt key is recovered across remounts for the same customer and request', () => {
  const backingStore = new MemoryStorage();
  const fingerprint = fingerprintCheckoutRequest(request());
  const firstRenderStorage = {
    getItem: backingStore.getItem.bind(backingStore),
    setItem: backingStore.setItem.bind(backingStore),
    removeItem: backingStore.removeItem.bind(backingStore),
  };
  const details = {
    customerName: 'Ama Mensah',
    phone: '024 123 4567',
    deliveryLocation: 'Accra',
    deliveryAddress: '12 Market Road',
    deliveryInstructions: 'Call at the gate',
  };
  const attempt = getOrCreateCheckoutAttempt(
    firstRenderStorage,
    'firebase-uid-a',
    fingerprint,
    details
  );
  const remountedStorage = {
    getItem: backingStore.getItem.bind(backingStore),
    setItem: backingStore.setItem.bind(backingStore),
    removeItem: backingStore.removeItem.bind(backingStore),
  };

  assert.deepEqual(
    getOrCreateCheckoutAttempt(remountedStorage, 'firebase-uid-a', fingerprint, details),
    attempt
  );
  assert.notEqual(
    getOrCreateCheckoutAttempt(remountedStorage, 'firebase-uid-b', fingerprint, details).key,
    attempt.key
  );
  assert.deepEqual(attempt.details, details);
});

test('same idempotency key cannot silently retry with changed cart or delivery details', () => {
  const storage = new MemoryStorage();
  const initialFingerprint = fingerprintCheckoutRequest(request());
  const details = {
    customerName: 'Ama Mensah',
    phone: '024 123 4567',
    deliveryLocation: 'Accra',
    deliveryAddress: '12 Market Road',
    deliveryInstructions: 'Call at the gate',
  };
  const attempt = getOrCreateCheckoutAttempt(storage, 'firebase-uid-a', initialFingerprint, details);
  const changedFingerprint = fingerprintCheckoutRequest(
    request({
      items: [{ listingId: 'listing-a', quantity: 2, unitPricePesewas: 12500 }],
    })
  );

  assert.throws(
    () => getOrCreateCheckoutAttempt(storage, 'firebase-uid-a', changedFingerprint, details),
    CheckoutAttemptMismatchError
  );
  const newAttempt = saveNewCheckoutAttempt(
    storage,
    'firebase-uid-a',
    changedFingerprint,
    details
  );
  assert.notEqual(newAttempt.key, attempt.key);
  assert.equal(
    getOrCreateCheckoutAttempt(storage, 'firebase-uid-a', changedFingerprint, details).key,
    newAttempt.key
  );
  clearCheckoutAttempt(storage, 'firebase-uid-a');
  assert.equal(storage.getItem('thrifted:cod-checkout-attempt:firebase-uid-a'), null);
});

test('checkout concurrency test rejects remote and unrecognized database URLs', () => {
  assert.throws(
    () =>
      getLocalSupabaseDatabaseConnection(
        'postgresql://postgres:secret@production.example.com:5432/postgres'
      ),
    /Refusing database writes/
  );
  assert.throws(
    () => getLocalSupabaseDatabaseConnection('postgresql://postgres:secret@localhost:5432/postgres'),
    /Refusing database writes/
  );
  assert.throws(
    () =>
      getLocalSupabaseDatabaseConnection(
        'postgresql://postgres:secret@localhost:55322/postgres'
      ),
    /Refusing database writes/
  );
  assert.equal(
    getLocalSupabaseDatabaseConnection(
      'postgresql://postgres:secret@localhost:55322/postgres',
      { allowAlternateLocalPort: true }
    ).port,
    '55322'
  );
  assert.equal(
    getLocalSupabaseDatabaseConnection().host,
    '127.0.0.1'
  );
});

test('checkout fingerprint changes when an item switches to an accepted offerId', () => {
  const listPriceFingerprint = fingerprintCheckoutRequest(
    request({
      items: [{ listingId: 'listing-a', quantity: 1, unitPricePesewas: 12500 }],
    })
  );
  const offerPriceFingerprint = fingerprintCheckoutRequest(
    request({
      items: [
        {
          listingId: 'listing-a',
          quantity: 1,
          unitPricePesewas: 10500,
          offerId: '30000000-0000-0000-0000-000000000001',
        },
      ],
    })
  );
  assert.notEqual(listPriceFingerprint, offerPriceFingerprint);
});


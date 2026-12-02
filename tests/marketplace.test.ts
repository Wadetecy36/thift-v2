import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptOfferDecision,
  CONDITION_DEFINITIONS,
  CONDITION_VALUES,
  createOfferDecision,
  DEFAULT_CONSENT_STATE,
  DEFAULT_NOTIFICATION_PREFERENCES,
  isProductReservedForAnotherBuyer,
  normalizeCondition,
  normalizeConsentState,
  normalizeNotificationPreferences,
  validateCartBeforeCheckout,
} from '../src/lib/marketplaceRules';
import { Offer, Product } from '../src/types/marketplace';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-test-1',
    title: 'Vintage Denim Overshirt',
    description: 'Clean medium-weight denim overshirt for everyday wear.',
    category: "Men's Clothing",
    gender: 'Men',
    brand: 'Levi’s',
    price: 150,
    condition: 'Slightly used',
    size: 'M',
    location: 'Accra',
    sellerId: 'seller-kofi',
    stock: 1,
    negotiable: true,
    deliveryOption: 'Pickup & Rider Delivery',
    popularity: 50,
    createdAt: '2026-01-10T10:00:00.000Z',
    garmentArt: {
      silhouette: 'jacket',
      primaryColor: '#1E3A5F',
    },
    active: true,
    ...overrides,
  };
}

test('Condition taxonomy supports strictly New, Slightly used, Used and normalizes legacy values', () => {
  assert.deepEqual(CONDITION_VALUES, ['New', 'Slightly used', 'Used']);
  assert.equal(CONDITION_DEFINITIONS.New, 'Unused or brand new');
  assert.equal(
    CONDITION_DEFINITIONS['Slightly used'],
    'Previously owned, with minimal signs of wear'
  );
  assert.equal(CONDITION_DEFINITIONS.Used, 'Previously worn, with visible signs of use');

  assert.equal(normalizeCondition('NEW'), 'New');
  assert.equal(normalizeCondition('new'), 'New');
  assert.equal(normalizeCondition('SLIGHTLY USED'), 'Slightly used');
  assert.equal(normalizeCondition('slightly_used'), 'Slightly used');
  assert.equal(normalizeCondition('USED'), 'Used');
  assert.equal(normalizeCondition(undefined), 'Used');
});

test('Fixed-price listings reject offers cleanly', () => {
  const fixedProduct = makeProduct({ negotiable: false });
  const decision = createOfferDecision({
    product: fixedProduct,
    offers: [],
    buyerId: 'buyer-1',
    buyerName: 'Akua',
    amount: 120,
  });

  assert.equal(decision.ok, false);
  assert.match(decision.reason || '', /fixed asking price/i);
});

test('Negotiable listings create Pending offers, validate positive amounts, and block duplicate open negotiations', () => {
  const product = makeProduct({ negotiable: true, price: 200 });

  const invalid = createOfferDecision({
    product,
    offers: [],
    buyerId: 'buyer-1',
    buyerName: 'Akua',
    amount: 0,
  });
  assert.equal(invalid.ok, false);

  const created = createOfferDecision({
    product,
    offers: [],
    buyerId: 'buyer-1',
    buyerName: 'Akua',
    amount: 165.4,
    message: 'Can pick up in Osu today',
    now: '2026-02-01T12:00:00.000Z',
  });
  assert.equal(created.ok, true);
  assert.ok(created.value);
  assert.equal(created.value.status, 'Pending');
  assert.equal(created.value.askingPrice, 200);
  assert.equal(created.value.currentProposedPrice, 165);

  const duplicate = createOfferDecision({
    product,
    offers: [created.value],
    buyerId: 'buyer-1',
    buyerName: 'Akua',
    amount: 170,
  });
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.reason || '', /active negotiation/i);
});

test('Accepting a single-stock offer locks agreedPrice, reserves item for other buyers, and expires competing offers', () => {
  const product = makeProduct({ id: 'prod-single', stock: 1, price: 180 });
  const offer1: Offer = {
    id: 'offer-1',
    productId: product.id,
    buyerId: 'buyer-a',
    buyerName: 'Buyer A',
    sellerId: product.sellerId,
    askingPrice: 180,
    currentProposedPrice: 150,
    status: 'Pending',
    lastActionBy: 'buyer',
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-01T10:00:00.000Z',
    history: [],
  };
  const offer2: Offer = {
    id: 'offer-2',
    productId: product.id,
    buyerId: 'buyer-b',
    buyerName: 'Buyer B',
    sellerId: product.sellerId,
    askingPrice: 180,
    currentProposedPrice: 140,
    status: 'Countered',
    lastActionBy: 'seller',
    createdAt: '2026-02-01T10:05:00.000Z',
    updatedAt: '2026-02-01T10:05:00.000Z',
    history: [],
  };

  const accepted = acceptOfferDecision({
    offerId: 'offer-1',
    actor: 'seller',
    offers: [offer1, offer2],
    products: [product],
    now: '2026-02-01T11:00:00.000Z',
  });

  assert.equal(accepted.ok, true);
  assert.ok(accepted.value);
  assert.equal(accepted.value.acceptedOffer.status, 'Accepted');
  assert.equal(accepted.value.acceptedOffer.agreedPrice, 150);

  const competing = accepted.value.offers.find((o) => o.id === 'offer-2');
  assert.equal(competing?.status, 'Expired');

  assert.equal(
    isProductReservedForAnotherBuyer(product.id, 'buyer-b', [product], accepted.value.offers),
    true
  );
  assert.equal(
    isProductReservedForAnotherBuyer(product.id, 'buyer-a', [product], accepted.value.offers),
    false
  );

  // Cart validation blocks Buyer B but permits Buyer A with agreed offer
  const cartB = validateCartBeforeCheckout({
    cart: [{ productId: product.id, quantity: 1 }],
    products: [product],
    offers: accepted.value.offers,
    buyerId: 'buyer-b',
  });
  assert.equal(cartB.ok, false);

  const cartA = validateCartBeforeCheckout({
    cart: [{ productId: product.id, quantity: 1, agreedPrice: 150, offerId: 'offer-1' }],
    products: [product],
    offers: accepted.value.offers,
    buyerId: 'buyer-a',
  });
  assert.equal(cartA.ok, true);
});

test('Accepting an offer on multi-stock item does not expire competing offers', () => {
  const multiProduct = makeProduct({ id: 'prod-multi', stock: 3, price: 100 });
  const offer1: Offer = {
    id: 'offer-m1',
    productId: multiProduct.id,
    buyerId: 'buyer-a',
    buyerName: 'Buyer A',
    sellerId: multiProduct.sellerId,
    askingPrice: 100,
    currentProposedPrice: 85,
    status: 'Pending',
    lastActionBy: 'buyer',
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-01T10:00:00.000Z',
    history: [],
  };
  const offer2: Offer = {
    id: 'offer-m2',
    productId: multiProduct.id,
    buyerId: 'buyer-b',
    buyerName: 'Buyer B',
    sellerId: multiProduct.sellerId,
    askingPrice: 100,
    currentProposedPrice: 90,
    status: 'Pending',
    lastActionBy: 'buyer',
    createdAt: '2026-02-01T10:05:00.000Z',
    updatedAt: '2026-02-01T10:05:00.000Z',
    history: [],
  };

  const accepted = acceptOfferDecision({
    offerId: 'offer-m1',
    actor: 'seller',
    offers: [offer1, offer2],
    products: [multiProduct],
  });

  assert.equal(accepted.ok, true);
  assert.equal(accepted.value?.offers.find((o) => o.id === 'offer-m2')?.status, 'Pending');
  assert.equal(
    isProductReservedForAnotherBuyer(multiProduct.id, 'buyer-b', [multiProduct], accepted.value!.offers),
    false
  );
});

test('validateCartBeforeCheckout rejects consumed offers and empty carts', () => {
  const product = makeProduct({ id: 'prod-check', stock: 1 });
  assert.equal(
    validateCartBeforeCheckout({ cart: [], products: [product], offers: [], buyerId: 'b1' }).ok,
    false
  );

  const consumedOffer: Offer = {
    id: 'offer-consumed',
    productId: product.id,
    buyerId: 'b1',
    buyerName: 'Buyer 1',
    sellerId: product.sellerId,
    askingPrice: 150,
    currentProposedPrice: 120,
    agreedPrice: 120,
    status: 'Accepted',
    lastActionBy: 'seller',
    consumedByOrderRef: 'THF-9999',
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-01T10:00:00.000Z',
    history: [],
  };

  const res = validateCartBeforeCheckout({
    cart: [{ productId: product.id, quantity: 1, agreedPrice: 120, offerId: 'offer-consumed' }],
    products: [product],
    offers: [consumedOffer],
    buyerId: 'b1',
  });
  assert.equal(res.ok, false);
});

test('Privacy consent and notification defaults keep non-essential categories strictly off', () => {
  assert.equal(DEFAULT_CONSENT_STATE.decided, false);
  assert.equal(DEFAULT_CONSENT_STATE.categories.necessary, true);
  assert.equal(DEFAULT_CONSENT_STATE.categories.functional, false);
  assert.equal(DEFAULT_CONSENT_STATE.categories.analytics, false);
  assert.equal(DEFAULT_CONSENT_STATE.categories.marketing, false);

  const normalizedConsent = normalizeConsentState({
    decided: true,
    categories: { necessary: false, functional: true },
  });
  assert.equal(normalizedConsent.categories.necessary, true);
  assert.equal(normalizedConsent.categories.functional, true);
  assert.equal(normalizedConsent.categories.analytics, false);
  assert.equal(normalizedConsent.categories.marketing, false);

  assert.equal(DEFAULT_NOTIFICATION_PREFERENCES.essentialTransactions, true);
  assert.equal(DEFAULT_NOTIFICATION_PREFERENCES.marketingEmails, false);

  const normalizedPrefs = normalizeNotificationPreferences({
    essentialTransactions: false,
    marketingEmails: undefined,
  });
  assert.equal(normalizedPrefs.essentialTransactions, true);
  assert.equal(normalizedPrefs.marketingEmails, false);
});

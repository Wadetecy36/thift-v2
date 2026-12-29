import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CATEGORY_VALUES,
  DELIVERY_FEE_PESEWAS,
  FREE_DELIVERY_OVER_PESEWAS,
  PLACEHOLDER_IMAGE,
  STORE_SETTINGS,
  addressFromDb,
  addressToDbInput,
  conditionFromDb,
  conditionToDb,
  conversationFromMarketplace,
  customersFromOrders,
  emptyState,
  genderForCategory,
  ghsToPesewas,
  isCategory,
  isConditionGrade,
  normalizeCategory,
  notificationFromApp,
  notificationHref,
  notificationKind,
  offerFromLegacy,
  offerStatusFromDb,
  orderFromDb,
  orderStatusFromDb,
  orderStatusToDb,
  paymentStatusFromDb,
  pesewasToGhs,
  productFromAdminItem,
  productFromLegacy,
  productFromSellerListing,
  sellerFromProfile,
  sessionFromFirebase,
} from '../src/v0/lib/mapping';
import type { AdminInventoryItem } from '../src/lib/supabase/inventory';
import type { CustomerOrder } from '../src/lib/supabase/orders';
import type { SellerListingRecord } from '../src/lib/supabase/sellerListings';
import type {
  ClientMarketplaceMessage,
  MarketplaceConversation,
} from '../src/lib/supabase/messaging';
import type {
  AppNotification,
  Offer as LegacyOffer,
  Product as LegacyProduct,
} from '../src/types/marketplace';
import type { Order, Product } from '../src/v0/lib/types';

function legacyProduct(overrides: Partial<LegacyProduct> = {}): LegacyProduct {
  return {
    id: 'listing-1',
    title: 'Vintage Denim Jacket',
    description: 'A sturdy jacket.',
    category: "Men's Clothing",
    gender: 'Men',
    brand: "Levi's",
    price: 180,
    previousPrice: 260,
    condition: 'Slightly used',
    size: 'M',
    location: 'Accra',
    sellerId: 'seller-1',
    stock: 2,
    negotiable: true,
    popularity: 10,
    createdAt: '2026-12-20T10:00:00.000Z',
    deliveryOption: 'Rider Delivery',
    imageUrl: 'https://media.example/one.webp',
    images: ['https://media.example/one.webp', 'https://media.example/two.webp'],
    garmentArt: { conditionGrade: 'Slight use' } as LegacyProduct['garmentArt'],
    active: true,
    ...overrides,
  };
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    reference: 'THR-20261228-AA00000000000001',
    createdAt: '2026-12-28T10:00:00.000Z',
    customerId: 'customer-1',
    customerName: 'Ama Mensah',
    phone: '0244000111',
    fulfilment: 'delivery',
    address: { line1: '4 Adwoa Road', city: 'Kumasi', region: '' },
    items: [
      {
        productId: 'listing-1',
        name: 'Vintage Denim Jacket',
        brand: "Levi's",
        image: 'https://media.example/one.webp',
        size: 'M',
        unitPrice: 180,
        quantity: 1,
      },
    ],
    subtotal: 180,
    deliveryFee: 0,
    total: 180,
    status: 'pending',
    paymentMethod: 'cod',
    paymentStatus: 'unpaid',
    timeline: [{ status: 'pending', at: '2026-12-28T10:00:00.000Z' }],
    ...overrides,
  };
}

function dbOrder(overrides: Record<string, unknown> = {}): CustomerOrder {
  return {
    id: '5f6c1f1e-1111-4111-8111-111111111111',
    customer_uid: 'customer-1',
    order_reference: 'THR-20261228-AA00000000000001',
    idempotency_key: 'idem-1',
    status: 'processing',
    payment_method: 'cod',
    payment_status: 'unpaid',
    paid_at: null,
    customer_name: 'Ama Mensah',
    customer_phone: '0244000111',
    delivery_location: 'Kumasi',
    delivery_address: '4 Adwoa Road',
    delivery_instructions: 'Near the junction',
    subtotal_pesewas: 18000,
    delivery_fee_pesewas: 0,
    total_pesewas: 18000,
    created_at: '2026-12-28T10:00:00.000Z',
    updated_at: '2026-12-28T11:00:00.000Z',
    request_fingerprint: 'fp',
    order_items: [
      {
        id: 'item-1',
        order_id: '5f6c1f1e-1111-4111-8111-111111111111',
        listing_id: 'listing-1',
        product_name: 'Vintage Denim Jacket',
        product_image_reference: 'https://media.example/one.webp',
        unit_price_pesewas: 18000,
        quantity: 1,
        line_total_pesewas: 18000,
        seller_uid: 'seller-1',
        created_at: '2026-12-28T10:00:00.000Z',
        fulfillment_status: 'processing',
        offer_id: null,
      },
    ],
    ...overrides,
  } as unknown as CustomerOrder;
}

function adminItem(overrides: Partial<AdminInventoryItem> = {}): AdminInventoryItem {
  return {
    id: 'listing-1',
    sellerId: 'seller-1',
    sellerShopName: 'THRIFTED',
    categoryId: 'cat-1',
    categoryName: 'Bags',
    categorySlug: 'bags',
    title: 'Leather Saddle Bag',
    description: 'A small leather bag.',
    defects: null,
    gender: 'Unisex',
    brand: 'Local Artisan',
    pricePesewas: 9000,
    previousPricePesewas: 12000,
    acquisitionCostPesewas: 0,
    cleaningRepairCostPesewas: 0,
    currency: 'GHS',
    condition: 'Used',
    size: 'One size',
    location: 'Accra',
    stock: 1,
    negotiable: true,
    deliveryOption: 'Rider Delivery',
    status: 'published',
    garmentArt: { conditionGrade: 'Worn' } as AdminInventoryItem['garmentArt'],
    images: [
      {
        id: 'img-b',
        listingId: 'listing-1',
        storagePath: 'seller-1/listing-1/b.webp',
        position: 2,
        signedUrl: 'https://media.example/b.webp',
      },
      {
        id: 'img-a',
        listingId: 'listing-1',
        storagePath: 'seller-1/listing-1/a.webp',
        position: 1,
        signedUrl: 'https://media.example/a.webp',
      },
    ],
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

test('money conversion and backend delivery rules', () => {
  assert.equal(pesewasToGhs(2500), 25);
  assert.equal(pesewasToGhs(35000), 350);
  assert.equal(pesewasToGhs(999), 9.99);
  assert.equal(ghsToPesewas(25), 2500);
  assert.equal(ghsToPesewas(9.99), 999);
  assert.equal(ghsToPesewas(0.1 + 0.2), 30);

  assert.equal(DELIVERY_FEE_PESEWAS, 2500);
  assert.equal(FREE_DELIVERY_OVER_PESEWAS, 35000);
  assert.equal(STORE_SETTINGS.deliveryFee, 25);
  assert.equal(STORE_SETTINGS.freeDeliveryOver, 350);
  assert.match(STORE_SETTINGS.deliveryInfo, /GH₵ 25/);
  assert.match(STORE_SETTINGS.deliveryInfo, /GH₵ 350/);
  assert.deepEqual(STORE_SETTINGS.pickupPoints, []);
  assert.equal(STORE_SETTINGS.announcement, '');
});

test('condition grades map between four-tier display and three database values', () => {
  assert.equal(isConditionGrade('Minted'), true);
  assert.equal(isConditionGrade('Slight use'), true);
  assert.equal(isConditionGrade('Worn'), true);
  assert.equal(isConditionGrade('Thrift'), true);
  assert.equal(isConditionGrade('New'), false);

  assert.equal(conditionFromDb('New', 'Minted'), 'Minted');
  assert.equal(conditionFromDb('Used', 'Slight use'), 'Slight use');
  assert.equal(conditionFromDb('Used', 'Thrift'), 'Thrift');
  assert.equal(conditionFromDb('New', null), 'Minted');
  assert.equal(conditionFromDb('Slightly used', undefined), 'Slight use');
  assert.equal(conditionFromDb('Used', 'bogus'), 'Worn');
  assert.equal(conditionFromDb('unknown', null), 'Worn');

  assert.equal(conditionToDb('Minted'), 'New');
  assert.equal(conditionToDb('Slight use'), 'Slightly used');
  assert.equal(conditionToDb('Worn'), 'Used');
  assert.equal(conditionToDb('Thrift'), 'Used');
});

test('canonical categories, normalization and gender derivation', () => {
  assert.deepEqual(CATEGORY_VALUES, [
    "Women's Clothing",
    "Men's Clothing",
    'Shoes',
    'Bags',
    'Accessories',
    'Streetwear',
    'Vintage',
    'Sportswear',
  ]);
  assert.equal(isCategory('Shoes'), true);
  assert.equal(isCategory('shoes'), false);
  assert.equal(normalizeCategory('Bags'), 'Bags');
  assert.equal(normalizeCategory('Unknown'), 'Vintage');
  assert.equal(normalizeCategory(null), 'Vintage');

  assert.equal(genderForCategory("Women's Clothing"), 'Women');
  assert.equal(genderForCategory("Men's Clothing"), 'Men');
  assert.equal(genderForCategory('Shoes'), 'Unisex');
  assert.equal(genderForCategory('Vintage'), 'Unisex');
});

test('order, payment and offer status mapping covers backend and UI vocabularies', () => {
  assert.equal(orderStatusFromDb('pending'), 'pending');
  assert.equal(orderStatusFromDb('confirmed'), 'confirmed');
  assert.equal(orderStatusFromDb('processing'), 'packed');
  assert.equal(orderStatusFromDb('dispatched'), 'shipped');
  assert.equal(orderStatusFromDb('delivered'), 'delivered');
  assert.equal(orderStatusFromDb('cancelled'), 'cancelled');
  assert.equal(orderStatusFromDb('mystery'), 'pending');

  assert.equal(orderStatusToDb('pending'), 'pending');
  assert.equal(orderStatusToDb('confirmed'), 'confirmed');
  assert.equal(orderStatusToDb('packed'), 'processing');
  assert.equal(orderStatusToDb('shipped'), 'dispatched');
  assert.equal(orderStatusToDb('delivered'), 'delivered');
  assert.equal(orderStatusToDb('cancelled'), 'cancelled');

  assert.equal(paymentStatusFromDb('unpaid'), 'unpaid');
  assert.equal(paymentStatusFromDb('paid'), 'paid_on_delivery');
  assert.equal(paymentStatusFromDb('paid_on_delivery'), 'paid_on_delivery');
  assert.equal(paymentStatusFromDb('anything-else'), 'unpaid');

  for (const status of ['Pending', 'Countered', 'Accepted', 'Rejected', 'Withdrawn', 'Expired']) {
    assert.equal(offerStatusFromDb(status), status.toLowerCase());
  }
  assert.equal(offerStatusFromDb('  ACCEPTED '), 'accepted');
  assert.equal(offerStatusFromDb('unknown'), 'pending');
});

test('productFromLegacy maps images, condition, category, tags and fallbacks', () => {
  const product = productFromLegacy(legacyProduct());
  assert.equal(product.id, 'listing-1');
  assert.equal(product.name, 'Vintage Denim Jacket');
  assert.equal(product.price, 180);
  assert.equal(product.originalPrice, 260);
  assert.equal(product.condition, 'Slight use');
  assert.equal(product.category, "Men's Clothing");
  assert.equal(product.image, 'https://media.example/one.webp');
  assert.deepEqual(product.images, [
    'https://media.example/one.webp',
    'https://media.example/two.webp',
  ]);
  assert.deepEqual(product.tags, ["Levi's", "Men's Clothing", 'Men', 'Slightly used', 'M']);
  assert.equal(product.published, true);
  assert.equal(product.archived, false);
  assert.ok(product.hoursAgo >= 0);

  const sparse = productFromLegacy(
    legacyProduct({
      brand: '',
      category: 'Unsupported' as LegacyProduct['category'],
      imageUrl: undefined,
      images: [],
      active: false,
      previousPrice: undefined,
      condition: 'New',
      garmentArt: {} as LegacyProduct['garmentArt'],
    }),
  );
  assert.equal(sparse.brand, 'Unbranded');
  assert.equal(sparse.category, 'Vintage');
  assert.equal(sparse.image, PLACEHOLDER_IMAGE);
  assert.deepEqual(sparse.images, [PLACEHOLDER_IMAGE]);
  assert.equal(sparse.published, false);
  assert.equal(sparse.originalPrice, undefined);
  assert.equal(sparse.condition, 'Minted');
});

test('productFromSellerListing sorts images and reflects listing status', () => {
  const record = {
    product: legacyProduct({ imageUrl: 'https://media.example/product.webp' }),
    seller: {
      id: 'seller-1',
      name: 'THRIFTED',
      email: '',
      phone: '',
      status: 'active',
      authorization: 'store_owner',
      joinedAt: '2026-12-01T00:00:00.000Z',
      note: '',
    },
    status: 'published',
    categoryId: 'cat-1',
    images: [
      {
        id: 'img-2',
        listingId: 'listing-1',
        storagePath: 'seller-1/listing-1/2.webp',
        position: 2,
        signedUrl: 'https://media.example/second.webp',
      },
      {
        id: 'img-1',
        listingId: 'listing-1',
        storagePath: 'seller-1/listing-1/1.webp',
        position: 1,
        signedUrl: 'https://media.example/first.webp',
      },
      {
        id: 'img-3',
        listingId: 'listing-1',
        storagePath: 'seller-1/listing-1/3.webp',
        position: 3,
        signedUrl: null,
      },
    ],
  } as unknown as SellerListingRecord;
  const product = productFromSellerListing(record);
  assert.equal(product.image, 'https://media.example/first.webp');
  assert.deepEqual(product.images, [
    'https://media.example/first.webp',
    'https://media.example/second.webp',
  ]);
  assert.deepEqual(product.imageRecords, [
    {
      id: 'img-1',
      storagePath: 'seller-1/listing-1/1.webp',
      url: 'https://media.example/first.webp',
    },
    {
      id: 'img-2',
      storagePath: 'seller-1/listing-1/2.webp',
      url: 'https://media.example/second.webp',
    },
    {
      id: 'img-3',
      storagePath: 'seller-1/listing-1/3.webp',
      url: null,
    },
  ]);

  const paused = productFromSellerListing({ ...record, status: 'paused' });
  assert.equal(paused.published, false);
  assert.equal(paused.archived, true);

  const draft = productFromSellerListing({ ...record, status: 'draft' });
  assert.equal(draft.published, false);
  assert.equal(draft.archived, false);

  const fallback = productFromSellerListing({ ...record, images: [] });
  assert.equal(fallback.image, 'https://media.example/product.webp');
  assert.deepEqual(fallback.images, [
    'https://media.example/one.webp',
    'https://media.example/two.webp',
  ]);
});

test('productFromAdminItem converts pesewas, sorts images and maps status', () => {
  const product = productFromAdminItem(adminItem());
  assert.equal(product.name, 'Leather Saddle Bag');
  assert.equal(product.price, 90);
  assert.equal(product.originalPrice, 120);
  assert.equal(product.condition, 'Worn');
  assert.equal(product.category, 'Bags');
  assert.equal(product.image, 'https://media.example/a.webp');
  assert.deepEqual(product.images, ['https://media.example/a.webp', 'https://media.example/b.webp']);
  assert.equal(product.imageRecords?.[0]?.id, 'img-a');
  assert.equal(product.published, true);
  assert.equal(product.archived, false);

  const paused = productFromAdminItem(adminItem({ status: 'paused', previousPricePesewas: null }));
  assert.equal(paused.published, false);
  assert.equal(paused.archived, true);
  assert.equal(paused.originalPrice, undefined);

  const noImages = productFromAdminItem(adminItem({ images: [], garmentArt: { conditionGrade: 'Minted' } as AdminInventoryItem['garmentArt'] }));
  assert.equal(noImages.image, PLACEHOLDER_IMAGE);
  assert.deepEqual(noImages.images, [PLACEHOLDER_IMAGE]);
  assert.equal(noImages.condition, 'Minted');
});

test('orderFromDb maps pesewas, delivery-only fulfilment, items and timeline', () => {
  const lookup = new Map<string, Product>([
    ['listing-1', productFromLegacy(legacyProduct())],
  ]);
  const order = orderFromDb(dbOrder(), lookup);
  assert.equal(order.id, '5f6c1f1e-1111-4111-8111-111111111111');
  assert.equal(order.reference, 'THR-20261228-AA00000000000001');
  assert.equal(order.status, 'packed');
  assert.equal(order.fulfilment, 'delivery');
  assert.equal(order.paymentMethod, 'cod');
  assert.equal(order.paymentStatus, 'unpaid');
  assert.equal(order.subtotal, 180);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.total, 180);
  assert.deepEqual(order.address, {
    line1: '4 Adwoa Road',
    landmark: 'Near the junction',
    city: 'Kumasi',
    region: '',
  });
  assert.equal(order.note, 'Near the junction');
  assert.deepEqual(order.items[0], {
    productId: 'listing-1',
    name: 'Vintage Denim Jacket',
    brand: "Levi's",
    image: 'https://media.example/one.webp',
    size: 'M',
    condition: 'Slight use',
    sellerId: 'seller-1',
    unitPrice: 180,
    quantity: 1,
  });
  assert.deepEqual(order.timeline, [
    { status: 'pending', at: '2026-12-28T10:00:00.000Z' },
    { status: 'packed', at: '2026-12-28T11:00:00.000Z' },
  ]);

  const noLookup = orderFromDb(
    dbOrder({ status: 'pending', delivery_instructions: null, delivery_location: 'Accra' }),
  );
  assert.equal(noLookup.status, 'pending');
  assert.equal(noLookup.note, undefined);
  assert.equal(noLookup.address?.landmark, undefined);
  assert.equal(noLookup.items[0]?.image, 'https://media.example/one.webp');
  assert.equal(noLookup.items[0]?.brand, '');
  assert.deepEqual(noLookup.timeline, [
    { status: 'pending', at: '2026-12-28T10:00:00.000Z' },
  ]);

  const delivered = orderFromDb(
    dbOrder({
      status: 'delivered',
      payment_status: 'paid',
      paid_at: '2026-12-29T09:00:00.000Z',
      updated_at: '2026-12-29T10:00:00.000Z',
    }),
  );
  assert.equal(delivered.status, 'delivered');
  assert.equal(delivered.paymentStatus, 'paid_on_delivery');
  assert.deepEqual(delivered.timeline, [
    { status: 'pending', at: '2026-12-28T10:00:00.000Z' },
    { status: 'delivered', at: '2026-12-29T09:00:00.000Z' },
  ]);

  const noImage = orderFromDb(
    dbOrder({
      order_items: [
        {
          ...dbOrder().order_items[0],
          listing_id: null,
          product_image_reference: null,
        },
      ],
    }),
  );
  assert.equal(noImage.items[0]?.productId, 'item-1');
  assert.equal(noImage.items[0]?.image, PLACEHOLDER_IMAGE);
});

test('offerFromLegacy prefers agreed price, latest message and response timestamp', () => {
  const offer = {
    id: 'offer-1',
    productId: 'listing-1',
    buyerId: 'customer-1',
    buyerName: 'Ama Mensah',
    sellerId: 'seller-1',
    askingPrice: 150,
    currentProposedPrice: 120,
    agreedPrice: 125,
    status: 'Accepted',
    lastActionBy: 'seller',
    history: [
      {
        id: 'event-1',
        actor: 'buyer',
        action: 'offered',
        amount: 120,
        message: 'Would you take 120?',
        timestamp: '2026-12-28T10:00:00.000Z',
      },
      {
        id: 'event-2',
        actor: 'seller',
        action: 'countered',
        amount: 125,
        message: 'Meet me at 125.',
        timestamp: '2026-12-28T11:00:00.000Z',
      },
      {
        id: 'event-3',
        actor: 'buyer',
        action: 'accepted',
        amount: 125,
        timestamp: '2026-12-28T12:00:00.000Z',
      },
    ],
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T12:00:00.000Z',
  } as LegacyOffer;

  const mapped = offerFromLegacy(offer);
  assert.equal(mapped.amount, 125);
  assert.equal(mapped.status, 'accepted');
  assert.equal(mapped.message, 'Meet me at 125.');
  assert.equal(mapped.respondedAt, '2026-12-28T12:00:00.000Z');
  assert.equal(mapped.askingPrice, 150);

  const pending = offerFromLegacy({
    ...offer,
    agreedPrice: undefined,
    status: 'Pending',
    history: [offer.history[0]!],
  });
  assert.equal(pending.amount, 120);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.respondedAt, undefined);
});

test('notifications map kind, role-aware hrefs and read state', () => {
  assert.equal(notificationKind('offer_received'), 'offer');
  assert.equal(notificationKind('order_dispatched'), 'order');
  assert.equal(notificationKind('listing_moderated'), 'alert');

  const base: AppNotification = {
    id: 'notif-1',
    recipientUid: 'uid-1',
    recipientRole: 'buyer',
    type: 'order_confirmed',
    title: 'Order confirmed',
    message: 'Your order is confirmed.',
    entityType: 'order',
    entityId: 'order-123',
    isRead: false,
    createdAt: '2026-12-28T10:00:00.000Z',
  };

  assert.equal(notificationHref(base), '/account/orders/order-123');
  assert.equal(notificationHref({ ...base, entityType: 'offer' }), '/account/offers');
  assert.equal(notificationHref({ ...base, entityType: 'listing', entityId: 'listing 1' }), '/product/listing%201');
  assert.equal(notificationHref({ ...base, entityId: '' }), '/account/orders');
  assert.equal(notificationHref({ ...base, recipientRole: 'seller', entityType: 'order' }), '/owner/orders/order-123');
  assert.equal(notificationHref({ ...base, recipientRole: 'seller', entityType: 'offer' }), '/owner/offers');
  assert.equal(notificationHref({ ...base, recipientRole: 'seller', entityType: 'listing' }), '/owner/inventory');
  assert.equal(notificationHref({ ...base, recipientRole: 'admin', entityType: 'order' }), '/admin/orders/order-123');
  assert.equal(notificationHref({ ...base, recipientRole: 'admin', entityType: 'offer' }), '/admin/offers');
  assert.equal(notificationHref({ ...base, recipientRole: 'admin', entityType: 'listing' }), '/admin/products');
  assert.equal(
    notificationHref({ ...base, recipientRole: 'admin', entityType: 'order', entityId: '' }),
    '/admin/orders',
  );
  assert.equal(
    notificationHref({ ...base, recipientRole: 'seller', entityType: 'order', entityId: '' }),
    '/owner/orders',
  );

  const mapped = notificationFromApp(base);
  assert.deepEqual(mapped, {
    id: 'notif-1',
    audience: 'customer',
    customerId: 'uid-1',
    kind: 'order',
    title: 'Order confirmed',
    body: 'Your order is confirmed.',
    href: '/account/orders/order-123',
    createdAt: '2026-12-28T10:00:00.000Z',
    read: false,
  });
  const adminMapped = notificationFromApp({ ...base, recipientRole: 'admin', isRead: true });
  assert.equal(adminMapped.audience, 'admin');
  assert.equal(adminMapped.customerId, undefined);
  assert.equal(adminMapped.read, true);
});

test('conversationFromMarketplace maps senders, read state, subject and viewer context', () => {
  const conversation = {
    id: 'conv-1',
    buyerUid: 'buyer-1',
    sellerUid: 'seller-1',
    listingId: 'listing-1',
    listingTitleSnapshot: 'Saved listing title',
    lastMessageAt: '2026-12-28T12:00:00.000Z',
    lastMessagePreview: 'Thanks!',
    lastMessageSenderUid: 'seller-1',
    buyerUnreadCount: 1,
    sellerUnreadCount: 0,
    buyerLastReadAt: null,
    sellerLastReadAt: null,
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T12:00:00.000Z',
  } as MarketplaceConversation;
  const messages = [
    {
      id: 'm-1',
      conversationId: 'conv-1',
      senderUid: 'buyer-1',
      recipientUid: 'seller-1',
      body: 'Is it available?',
      clientMessageId: null,
      attachmentKey: null,
      attachmentUrl: null,
      attachmentMime: null,
      attachmentSizeBytes: null,
      createdAt: '2026-12-28T10:30:00.000Z',
      deliveredAt: null,
      readAt: '2026-12-28T11:00:00.000Z',
      deliveryState: 'sent',
    },
    {
      id: 'm-2',
      conversationId: 'conv-1',
      senderUid: 'seller-1',
      recipientUid: 'buyer-1',
      body: 'Yes it is.',
      clientMessageId: null,
      attachmentKey: null,
      attachmentUrl: null,
      attachmentMime: null,
      attachmentSizeBytes: null,
      createdAt: '2026-12-28T12:00:00.000Z',
      deliveredAt: '2026-12-28T12:01:00.000Z',
      readAt: null,
      deliveryState: 'read',
    },
  ] as unknown as ClientMarketplaceMessage[];

  const mapped = conversationFromMarketplace(conversation, messages, {
    uid: 'buyer-1',
    role: 'customer',
    name: 'Ama Mensah',
  });
  assert.equal(mapped.id, 'conv-1');
  assert.equal(mapped.customerId, 'buyer-1');
  assert.equal(mapped.customerName, 'Ama Mensah');
  assert.equal(mapped.subject, 'Saved listing title');
  assert.equal(mapped.listingId, 'listing-1');
  assert.equal(mapped.orderId, undefined);
  assert.equal(mapped.updatedAt, '2026-12-28T12:00:00.000Z');
  assert.equal(mapped.messages[0]?.sender, 'customer');
  assert.equal(mapped.messages[0]?.read, true);
  assert.equal(mapped.messages[1]?.sender, 'store');
  assert.equal(mapped.messages[1]?.read, true);
  assert.equal(mapped.unreadCount, 1);

  const adminView = conversationFromMarketplace(
    { ...conversation, listingTitleSnapshot: null, lastMessageAt: null },
    [messages[0]!],
    { uid: 'admin-1', role: 'admin' },
    { customerName: 'Ama Mensah', listingTitle: 'Override title' },
  );
  assert.equal(adminView.subject, 'Override title');
  assert.equal(adminView.customerName, 'Ama Mensah');
  assert.equal(adminView.updatedAt, '2026-12-28T12:00:00.000Z');
  assert.equal(adminView.messages[0]?.read, true);

  const fallback = conversationFromMarketplace(
    { ...conversation, listingTitleSnapshot: null },
    [],
    { uid: 'buyer-1', role: 'customer' },
  );
  assert.equal(fallback.subject, 'Listing enquiry');
  assert.equal(fallback.customerName, 'THRIFTED customer');

  const storeViewer = conversationFromMarketplace(conversation, [], {
    uid: 'seller-1',
    role: 'owner',
  });
  assert.equal(storeViewer.customerName, 'THRIFTED customer');
  assert.equal(storeViewer.unreadCount, 0);

  const withAttachment = conversationFromMarketplace(
    conversation,
    [{ ...messages[0]!, attachmentKey: 'messages/conv-1/u1/a.webp', attachmentMime: 'image/webp' }],
    { uid: 'buyer-1', role: 'customer', name: 'Ama Mensah' },
  );
  assert.equal(withAttachment.messages[0]?.attachmentKey, 'messages/conv-1/u1/a.webp');
  assert.equal(withAttachment.messages[0]?.attachmentMime, 'image/webp');
});

test('address mapping converts database rows and input payloads', () => {
  const row = {
    id: 'addr-1',
    user_id: 'customer-1',
    label: null,
    recipient_name: 'Ama Mensah',
    phone: '0244000111',
    location: 'Accra',
    address: '12 Oxford Street',
    instructions: 'Behind the pharmacy',
    is_default: true,
    created_at: '2026-12-28T10:00:00.000Z',
    updated_at: '2026-12-28T10:00:00.000Z',
  } as unknown as Parameters<typeof addressFromDb>[0];
  const mapped = addressFromDb(row);
  assert.deepEqual(mapped, {
    id: 'addr-1',
    label: 'Home',
    recipient: 'Ama Mensah',
    phone: '0244000111',
    line1: '12 Oxford Street',
    landmark: 'Behind the pharmacy',
    city: 'Accra',
    region: '',
    isDefault: true,
  });

  const input = addressToDbInput(
    {
      label: '  ',
      recipient: ' Ama Mensah ',
      phone: ' 0244000111 ',
      line1: ' 12 Oxford Street ',
      landmark: '  ',
      city: ' Accra ',
      region: '',
      isDefault: true,
    },
    'customer-1',
  );
  assert.deepEqual(input, {
    user_id: 'customer-1',
    label: 'Home',
    recipient_name: 'Ama Mensah',
    phone: '0244000111',
    location: 'Accra',
    address: '12 Oxford Street',
    instructions: null,
    is_default: true,
  });
  assert.equal(
    addressToDbInput(
      {
        label: 'Work',
        recipient: 'Ama',
        phone: '0244000111',
        line1: '1 Road',
        landmark: ' Gate ',
        city: 'Kumasi',
        region: '',
      },
      'customer-1',
    ).instructions,
    'Gate',
  );
});

test('customersFromOrders derives active customers, merges and sorts newest first', () => {
  const orders = [
    makeOrder({
      id: 'o-1',
      customerId: 'customer-1',
      customerName: 'Ama Mensah',
      phone: '0244000111',
      createdAt: '2026-12-28T10:00:00.000Z',
      address: { line1: 'A', city: 'Accra', region: '' },
    }),
    makeOrder({
      id: 'o-2',
      customerId: 'customer-2',
      customerName: 'Kofi Boateng',
      phone: '0244000222',
      createdAt: '2026-12-27T10:00:00.000Z',
      address: { line1: 'B', city: 'Kumasi', region: '' },
    }),
    makeOrder({
      id: 'o-3',
      customerId: 'customer-1',
      customerName: 'Ama Mensah',
      phone: '0244000111',
      createdAt: '2026-12-29T10:00:00.000Z',
      address: { line1: 'C', city: 'Accra', region: '' },
    }),
  ];
  const customers = customersFromOrders(orders);
  assert.equal(customers.length, 2);
  assert.equal(customers[0]?.id, 'customer-1');
  assert.equal(customers[0]?.name, 'Ama Mensah');
  assert.equal(customers[0]?.city, 'Accra');
  assert.equal(customers[0]?.joinedAt, '2026-12-28T10:00:00.000Z');
  assert.equal(customers[0]?.status, 'active');
  assert.equal(customers[1]?.id, 'customer-2');
  assert.equal(customers[1]?.city, 'Kumasi');

  const withProfile = customersFromOrders(orders, {
    id: 'admin-1',
    name: 'THRIFTED Admin',
    email: 'admin@example.com',
    phone: '0244000444',
    city: 'Accra',
  });
  assert.equal(withProfile.length, 3);
  assert.equal(withProfile[0]?.id, 'admin-1');
  assert.equal(withProfile[0]?.status, 'active');
  assert.equal(withProfile[0]?.email, 'admin@example.com');

  const existingProfile = customersFromOrders(orders, {
    id: 'customer-1',
    name: 'Different',
    email: 'ama@example.com',
    phone: '000',
  });
  assert.equal(existingProfile.length, 2);
  assert.equal(existingProfile.find((c) => c.id === 'customer-1')?.name, 'Ama Mensah');
});

test('seller, session and empty state helpers', () => {
  const sellerRow = {
    user_id: 'seller-1',
    shop_name: 'THRIFTED',
    bio: 'Curated pre-loved.',
    location: 'Accra',
    created_at: '2026-12-01T00:00:00.000Z',
  } as Parameters<typeof sellerFromProfile>[0];
  assert.deepEqual(sellerFromProfile(sellerRow, true), {
    id: 'seller-1',
    name: 'THRIFTED',
    email: '',
    phone: '',
    status: 'active',
    authorization: 'store_owner',
    joinedAt: '2026-12-01T00:00:00.000Z',
    note: 'Curated pre-loved.',
  });
  assert.equal(sellerFromProfile(sellerRow, false).authorization, 'none');

  assert.equal(
    sessionFromFirebase(
      { uid: 'u-1', email: 'ama@example.com', displayName: 'Firebase Name' },
      { full_name: '  Ama Mensah  ' },
      'customer',
    ).name,
    'Ama Mensah',
  );
  assert.equal(
    sessionFromFirebase(
      { uid: 'u-2', email: 'owner@example.com', displayName: 'Owner Name' },
      null,
      'owner',
    ).name,
    'Owner Name',
  );
  assert.equal(
    sessionFromFirebase(
      { uid: 'u-3', email: 'admin@example.com', displayName: null },
      { full_name: '   ' },
      'admin',
    ).name,
    'admin',
  );
  assert.deepEqual(sessionFromFirebase({ uid: 'u-4', email: null, displayName: null }, null, 'customer'), {
    id: 'u-4',
    name: 'THRIFTED user',
    email: '',
    role: 'customer',
  });

  const state = emptyState({
    id: 'u-1',
    name: 'Ama Mensah',
    email: 'ama@example.com',
    role: 'customer',
  });
  assert.equal(state.session?.id, 'u-1');
  assert.equal(state.settings, STORE_SETTINGS);
  assert.deepEqual(state.products, []);
  assert.deepEqual(state.customers, []);
  assert.deepEqual(state.addresses, []);
  assert.deepEqual(state.orders, []);
  assert.deepEqual(state.offers, []);
  assert.deepEqual(state.conversations, []);
  assert.deepEqual(state.notifications, []);
  assert.deepEqual(state.sellers, []);
  assert.deepEqual(state.cart, []);
  assert.deepEqual(state.savedIds, []);
  assert.equal(emptyState(null).session, null);
});

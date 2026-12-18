export interface CheckoutRequest {
  customerName: string;
  phone: string;
  deliveryLocation: string;
  deliveryAddress: string;
  deliveryInstructions: string;
  items: readonly {
    listingId: string;
    quantity: number;
    unitPricePesewas: number;
    offerId?: string;
  }[];
}

export interface CheckoutAttempt {
  key: string;
  fingerprint: string;
  details: CheckoutDetails;
}

export interface CheckoutDetails {
  customerName: string;
  phone: string;
  deliveryLocation: string;
  deliveryAddress: string;
  deliveryInstructions: string;
}

export interface CheckoutAttemptStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class CheckoutAttemptMismatchError extends Error {
  constructor() {
    super('Checkout details changed. Start a new checkout attempt to continue safely.');
    this.name = 'CheckoutAttemptMismatchError';
  }
}

function storageKey(customerUid: string): string {
  return `thrifted:cod-checkout-attempt:${encodeURIComponent(customerUid)}`;
}

export function fingerprintCheckoutRequest(request: CheckoutRequest): string {
  const items = [...request.items]
    .map((item) => [item.listingId, item.quantity, item.unitPricePesewas, item.offerId ?? null] as const)
    .sort(([listingA], [listingB]) => listingA.localeCompare(listingB));

  return JSON.stringify([
    request.customerName.trim(),
    request.phone.replace(/[\s()-]/g, ''),
    request.deliveryLocation,
    request.deliveryAddress.trim(),
    request.deliveryInstructions.trim(),
    items,
  ]);
}

export function getOrCreateCheckoutAttempt(
  storage: CheckoutAttemptStorage,
  customerUid: string,
  fingerprint: string,
  details: CheckoutDetails
): CheckoutAttempt {
  const existing = loadCheckoutAttempt(storage, customerUid);
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw new CheckoutAttemptMismatchError();
    return existing;
  }

  return saveNewCheckoutAttempt(storage, customerUid, fingerprint, details);
}

export function saveNewCheckoutAttempt(
  storage: CheckoutAttemptStorage,
  customerUid: string,
  fingerprint: string,
  details: CheckoutDetails
): CheckoutAttempt {
  const attempt = { key: globalThis.crypto.randomUUID(), fingerprint, details };
  storage.setItem(storageKey(customerUid), JSON.stringify(attempt));
  return attempt;
}

export function loadCheckoutAttempt(
  storage: CheckoutAttemptStorage,
  customerUid: string
): CheckoutAttempt | null {
  const key = storageKey(customerUid);
  const serializedAttempt = storage.getItem(key);
  if (!serializedAttempt) return null;

  try {
    const attempt = JSON.parse(serializedAttempt) as CheckoutAttempt;
    if (
      typeof attempt.key === 'string' &&
      typeof attempt.fingerprint === 'string' &&
      typeof attempt.details?.customerName === 'string' &&
      typeof attempt.details.phone === 'string' &&
      typeof attempt.details.deliveryLocation === 'string' &&
      typeof attempt.details.deliveryAddress === 'string' &&
      typeof attempt.details.deliveryInstructions === 'string'
    ) {
      return attempt;
    }
  } catch {
    storage.removeItem(key);
  }
  storage.removeItem(key);
  return null;
}

export function clearCheckoutAttempt(storage: CheckoutAttemptStorage, customerUid: string): void {
  storage.removeItem(storageKey(customerUid));
}

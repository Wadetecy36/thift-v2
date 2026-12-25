import React, { useEffect, useState } from 'react';
import { Check, Handshake, Lock, MapPin, Plus, ShieldAlert, ShoppingBag, Smartphone } from 'lucide-react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, isValidGhanaPhone } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { GhanaLocation, PaymentMethod, SavedAddress } from '../types/marketplace';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { placeCodOrder } from '../lib/supabase/orders';
import {
  CheckoutAttemptMismatchError,
  clearCheckoutAttempt,
  fingerprintCheckoutRequest,
  getOrCreateCheckoutAttempt,
  loadCheckoutAttempt,
  saveNewCheckoutAttempt,
} from '../lib/checkoutAttempt';
import { parseGhsToPesewas } from '../lib/inventoryMath';
import { EmptyStateCard, PageHeader, StatusTag } from '../components/ui/Primitives';

const PAYMENT_OPTIONS: { method: PaymentMethod; note: string; accent: string }[] = [
  { method: 'MTN Mobile Money', note: 'Simulated MoMo prompt confirmation', accent: 'bg-brand-yellow text-brand-ink' },
  { method: 'Telecel Cash', note: 'Simulated Telecel Cash checkout', accent: 'bg-[#D93829] text-white' },
  { method: 'AT Money', note: 'Simulated AirtelTigo Money checkout', accent: 'bg-[#1D4E89] text-white' },
];

const QUICK_LABELS = ['Home', 'Campus / Hostel', 'Work', 'Other'];

export function CheckoutPage() {
  const {
    cart,
    getProductById,
    cartSubtotal,
    user,
    savedAddresses,
    saveAddress,
    placeDemoOrder,
    catalogSource,
    clearCart,
    offers,
    offersLoading,
    refreshOffers,
    refreshStorefrontCatalog,
  } = useMarketplace();
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const { navigate } = useRouter();
  const isSupabaseCheckout = catalogSource === 'supabase';

  const defaultAddress = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];

  const [selectedAddressId, setSelectedAddressId] = useState<string>(defaultAddress?.id || 'custom');
  const [customerName, setCustomerName] = useState(
    defaultAddress?.recipientName || user?.name || ''
  );
  const [phone, setPhone] = useState(defaultAddress?.phone || user?.phone || '');
  const [deliveryLocation, setDeliveryLocation] = useState<GhanaLocation>(
    defaultAddress?.location || user?.location || 'Accra'
  );
  const [deliveryAddress, setDeliveryAddress] = useState(defaultAddress?.address || '');
  const [deliveryInstructions, setDeliveryInstructions] = useState(
    defaultAddress?.instructions || ''
  );
  const [saveToProfile, setSaveToProfile] = useState(savedAddresses.length === 0);
  const [addressLabel, setAddressLabel] = useState('Home');
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MTN Mobile Money');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedDetailsKey, setConfirmedDetailsKey] = useState<string | null>(null);
  const [checkoutAttemptMismatch, setCheckoutAttemptMismatch] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    const savedAttempt = loadCheckoutAttempt(window.localStorage, firebaseUser.uid);
    if (!savedAttempt) return;
    const savedLocation = GHANA_LOCATIONS.find(
      (location) => location === savedAttempt.details.deliveryLocation
    );
    if (!savedLocation) return;
    setCustomerName(savedAttempt.details.customerName);
    setPhone(savedAttempt.details.phone);
    setDeliveryLocation(savedLocation);
    setDeliveryAddress(savedAttempt.details.deliveryAddress);
    setDeliveryInstructions(savedAttempt.details.deliveryInstructions);
    setSelectedAddressId('custom');
    setSaveToProfile(false);
  }, [firebaseUser?.uid]);

  const handleSelectSavedAddress = (addr: SavedAddress) => {
    setSelectedAddressId(addr.id);
    setCustomerName(addr.recipientName);
    setPhone(addr.phone);
    setDeliveryLocation(addr.location);
    setDeliveryAddress(addr.address);
    setDeliveryInstructions(addr.instructions || '');
    setSaveToProfile(false);
    setErrors({});
  };

  const handleUseCustomAddress = () => {
    setSelectedAddressId('custom');
    setCustomerName(user?.name || '');
    setPhone(user?.phone || '');
    setDeliveryLocation(user?.location || 'Accra');
    setDeliveryAddress('');
    setDeliveryInstructions('');
    setSaveToProfile(savedAddresses.length === 0);
    setErrors({});
  };

  const detailedItems = cart
    .map((c) => {
      const product = getProductById(c.productId);
      if (!product) return null;
      return { ...c, product };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const checkoutSubtotal = isSupabaseCheckout
    ? detailedItems.reduce(
        (sum, item) => sum + (item.agreedPrice ?? item.product.price) * item.quantity,
        0
      )
    : cartSubtotal;
  const hasMissingListings = isSupabaseCheckout && detailedItems.length !== cart.length;
  const invalidOfferItem = isSupabaseCheckout
    ? detailedItems.find((item) => {
        if (!item.offerId && item.agreedPrice === undefined) return false;
        if (
          !item.offerId ||
          item.agreedPrice === undefined ||
          item.agreedPrice <= 0 ||
          item.quantity !== 1
        ) {
          return true;
        }
        if (offersLoading || !firebaseUser) return false;
        const matchedOffer = offers.find((o) => o.id === item.offerId);
        return (
          !matchedOffer ||
          matchedOffer.productId !== item.productId ||
          matchedOffer.buyerId !== firebaseUser.uid ||
          matchedOffer.status !== 'Accepted' ||
          Boolean(matchedOffer.consumedByOrderRef) ||
          matchedOffer.agreedPrice !== item.agreedPrice
        );
      })
    : undefined;

  if (detailedItems.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <EmptyStateCard
          icon={ShoppingBag}
          title="No items to check out"
          description="Add at least one thrift item to your cart before checking out."
          primaryAction={{ label: 'Browse marketplace', to: '/' }}
        />
      </div>
    );
  }

  const deliveryFee = isSupabaseCheckout
    ? checkoutSubtotal >= 350 ? 0 : 25
    : fulfillmentMode === 'pickup' ? 0 : checkoutSubtotal >= 350 ? 0 : 25;
  const total = checkoutSubtotal + deliveryFee;
  const checkoutConfirmationKey = JSON.stringify({
    customerName,
    phone,
    deliveryLocation,
    deliveryAddress,
    deliveryInstructions,
    total,
    items: detailedItems.map((item) => [
      item.productId,
      item.quantity,
      item.agreedPrice ?? item.product.price,
      item.offerId ?? null,
    ]),
  });
  const hasConfirmedDetails = confirmedDetailsKey === checkoutConfirmationKey;
  const checkoutRequestFingerprint = fingerprintCheckoutRequest({
    customerName,
    phone,
    deliveryLocation,
    deliveryAddress,
    deliveryInstructions,
    items: detailedItems.map((item) => ({
      listingId: item.productId,
      quantity: item.quantity,
      unitPricePesewas: parseGhsToPesewas(item.agreedPrice ?? item.product.price) ?? -1,
      offerId: item.offerId,
    })),
  });

  const validate = () => {
    const next: Record<string, string> = {};
    if (customerName.trim().length < 2) next.customerName = 'Please enter your full name.';
    if (!isValidGhanaPhone(phone)) {
      next.phone = 'Enter a valid 10-digit Ghanaian number (e.g. 024 123 4567).';
    }
    if (fulfillmentMode === 'delivery' && deliveryAddress.trim().length < 5) {
      next.deliveryAddress = 'Enter your street, hostel, or closest landmark.';
    }
    if (isSupabaseCheckout && !firebaseUser) {
      next.account = 'Sign in with your THRIFTED account to place a COD order.';
    }
    if (invalidOfferItem) {
      next.offer = `The agreed offer for "${invalidOfferItem.product.title}" is no longer valid or already used. Remove it from your cart to continue.`;
    }
    if (hasMissingListings) {
      next.items = 'A cart listing is no longer available. Review your cart before placing the order.';
    }
    if (isSupabaseCheckout && !hasConfirmedDetails) {
      next.confirmation = 'Confirm your delivery details and cash-on-delivery total before placing the order.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !validate()) return;

    setIsSubmitting(true);
    setErrors({});
    try {
      if (fulfillmentMode === 'delivery' && selectedAddressId === 'custom' && saveToProfile) {
        saveAddress({
          label: addressLabel.trim() || 'Home',
          recipientName: customerName.trim(),
          phone: phone.trim(),
          location: deliveryLocation,
          address: deliveryAddress.trim(),
          instructions: deliveryInstructions.trim() || undefined,
          isDefault: savedAddresses.length === 0,
        });
      }

      if (isSupabaseCheckout) {
        if (!firebaseUser) return;
        const attempt = getOrCreateCheckoutAttempt(
          window.localStorage,
          firebaseUser.uid,
          checkoutRequestFingerprint,
          {
            customerName,
            phone,
            deliveryLocation,
            deliveryAddress,
            deliveryInstructions,
          }
        );
        const order = await placeCodOrder({
          idempotencyKey: attempt.key,
          customerName,
          phone,
          deliveryLocation,
          deliveryAddress,
          deliveryInstructions,
          items: detailedItems.map((item) => ({
            listingId: item.productId,
            quantity: item.quantity,
            unitPriceGhs: item.product.price,
            offerId: item.offerId,
            agreedPrice: item.agreedPrice,
          })),
        });
        clearCheckoutAttempt(window.localStorage, firebaseUser.uid);
        clearCart();
        void refreshOffers();
        void refreshStorefrontCatalog();
        navigate(`/order-confirmation/${encodeURIComponent(order.order_reference)}`);
      } else {
        const order = placeDemoOrder({
          customerName,
          phone,
          deliveryLocation,
          deliveryAddress:
            fulfillmentMode === 'pickup'
              ? `Local pickup in ${deliveryLocation} (${deliveryAddress.trim() || 'Arrange pickup spot with seller'})`
              : deliveryAddress,
          deliveryInstructions,
          paymentMethod,
          fulfillmentMode,
        });

        if (order) navigate(`/order-confirmation/${encodeURIComponent(order.reference)}`);
      }
    } catch (cause) {
      if (cause instanceof CheckoutAttemptMismatchError) {
        setCheckoutAttemptMismatch(true);
      }
      setErrors({
        submit: cause instanceof Error ? cause.message : 'Your order could not be placed. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-28 md:pb-8 space-y-6">
      <PageHeader
        backLink={{ to: '/cart', label: '← Back to cart' }}
        title={isSupabaseCheckout ? 'Checkout' : 'Checkout (Demo Mode)'}
        subtitle={
          isSupabaseCheckout
            ? 'Review your delivery details and confirm your cash-on-delivery total.'
            : 'Complete your simulated local checkout—no real payment is collected.'
        }
      />

      <div className="ui-card-muted px-4 py-3.5 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-brand-muted shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs sm:text-sm text-brand-ink space-y-0.5">
          {isSupabaseCheckout ? (
            <>
              <p className="font-semibold">Cash on delivery — payment is not collected now</p>
              <p className="text-brand-muted">
                Your order will be saved securely. Pay the total in cash when the order is delivered.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">Simulated Mobile Money Checkout — No Real Payment Processed</p>
              <p className="text-brand-muted">
                Do not enter MoMo PINs, OTPs, or financial credentials. Confirming creates a local demo order saved in your browser.
              </p>
            </>
          )}
        </div>
      </div>

      <form
        id="checkout-form"
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
      >
        <div className="lg:col-span-7 space-y-6">
          <section className="ui-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-brand-ink">1. Contact &amp; delivery</h2>
              <Link to="/profile" className="text-xs font-semibold text-brand-green hover:underline">
                {savedAddresses.length > 0 ? 'Manage saved addresses' : 'Set up profile & addresses'}
              </Link>
            </div>

            {savedAddresses.length > 0 && (
              <div className="space-y-2">
                <span className="ui-label">Saved addresses</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {savedAddresses.map((addr) => {
                    const active = selectedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-brand-green bg-brand-green-soft'
                            : 'border-brand-border bg-brand-cream hover:border-brand-ink/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-ink break-anywhere">
                            <MapPin className="w-3.5 h-3.5 text-brand-green shrink-0" />
                            {addr.label}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {addr.isDefault && <StatusTag tone="warning">Default</StatusTag>}
                            {active && <Check className="w-3.5 h-3.5 text-brand-green shrink-0" />}
                          </div>
                        </div>
                        <p className="text-xs font-medium text-brand-ink mt-1 truncate">
                          {addr.recipientName} · {addr.phone}
                        </p>
                        <p className="text-[11px] text-brand-muted truncate">
                          {addr.location} — {addr.address}
                        </p>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleUseCustomAddress}
                    className={`p-3 rounded-lg border border-dashed text-left transition-colors cursor-pointer flex items-center gap-2 ${
                      selectedAddressId === 'custom'
                        ? 'border-brand-green bg-brand-green-soft text-brand-green'
                        : 'border-brand-border bg-brand-cream text-brand-muted hover:text-brand-ink'
                    }`}
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-semibold">Use a different address</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-semibold text-brand-ink mb-1">
                  Full name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  aria-invalid={Boolean(errors.customerName)}
                  placeholder="e.g. Akua Mensah"
                  className="w-full min-h-[44px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
                />
                {errors.customerName && (
                  <p role="alert" className="text-xs text-brand-danger mt-1">
                    {errors.customerName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-semibold text-brand-ink mb-1">
                  Mobile number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={Boolean(errors.phone)}
                  placeholder="e.g. 024 123 4567"
                  className="w-full min-h-[44px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink tabular-nums"
                />
                {errors.phone && (
                  <p role="alert" className="text-xs text-brand-danger mt-1">
                    {errors.phone}
                  </p>
                )}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-brand-ink mb-2">Delivery method</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={fulfillmentMode === 'delivery'}
                  onClick={() => setFulfillmentMode('delivery')}
                  className={`min-h-[56px] p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    fulfillmentMode === 'delivery'
                      ? 'border-brand-green bg-brand-green-soft'
                      : 'border-brand-border bg-brand-cream'
                  }`}
                >
                  <p className="text-sm font-semibold text-brand-ink">Rider Delivery</p>
                  <p className="text-xs text-brand-muted mt-0.5 tabular-nums">
                    {checkoutSubtotal >= 350 ? 'Free over GH₵ 350' : 'GH₵ 25 delivery fee'}
                  </p>
                </button>
                {!isSupabaseCheckout && (
                  <button
                    type="button"
                    aria-pressed={fulfillmentMode === 'pickup'}
                    onClick={() => setFulfillmentMode('pickup')}
                    className={`min-h-[56px] p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      fulfillmentMode === 'pickup'
                        ? 'border-brand-green bg-brand-green-soft'
                        : 'border-brand-border bg-brand-cream'
                    }`}
                  >
                    <p className="text-sm font-semibold text-brand-ink">Local Pickup</p>
                    <p className="text-xs text-brand-muted mt-0.5">GH₵ 0 · Meet seller locally</p>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-loc" className="block text-xs font-semibold text-brand-ink mb-1">
                  City / Area *
                </label>
                <select
                  id="chk-loc"
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value as GhanaLocation)}
                  className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-sm text-brand-ink"
                >
                  {GHANA_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="chk-addr" className="block text-xs font-semibold text-brand-ink mb-1">
                  {fulfillmentMode === 'pickup' ? 'Preferred meetup landmark (optional)' : 'Address / Landmark *'}
                </label>
                <input
                  id="chk-addr"
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  aria-invalid={Boolean(errors.deliveryAddress)}
                  placeholder="e.g. Near Madina Market, White Gate"
                  className="w-full min-h-[44px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
                />
                {errors.deliveryAddress && (
                  <p role="alert" className="text-xs text-brand-danger mt-1">
                    {errors.deliveryAddress}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="chk-notes" className="block text-xs font-semibold text-brand-ink mb-1">
                Delivery instructions (optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Call when at the gate, or preferred delivery time..."
                className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-base sm:text-sm text-brand-ink"
              />
            </div>

            {fulfillmentMode === 'delivery' && selectedAddressId === 'custom' && (
              <div className="rounded-lg bg-brand-cream border border-brand-border p-3 space-y-2.5">
                <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 text-xs font-semibold text-brand-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveToProfile}
                    onChange={(e) => setSaveToProfile(e.target.checked)}
                    className="accent-brand-green w-5 h-5 sm:w-4 sm:h-4 rounded"
                  />
                  <span>Save this address to my profile for faster checkout</span>
                </label>

                {saveToProfile && (
                  <div className="flex flex-wrap items-center gap-1.5 sm:pl-6">
                    <span className="text-[11px] text-brand-muted mr-1">Label:</span>
                    {QUICK_LABELS.map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        aria-pressed={addressLabel === lbl}
                        onClick={() => setAddressLabel(lbl)}
                        className={`min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-md text-xs sm:text-[11px] font-semibold transition-colors cursor-pointer ${
                          addressLabel === lbl
                            ? 'bg-brand-green text-white'
                            : 'bg-brand-surface border border-brand-border text-brand-ink hover:border-brand-green/50'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="ui-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-brand-ink">
                {isSupabaseCheckout ? '2. Payment method' : '2. Mobile Money option (Demo)'}
              </h2>
              <Smartphone className="w-4 h-4 text-brand-green" aria-hidden="true" />
            </div>

            {isSupabaseCheckout ? (
              <div className="rounded-lg border border-brand-green bg-brand-green-soft p-4">
                <p className="text-sm font-semibold text-brand-ink">Cash on delivery</p>
                <p className="text-xs text-brand-muted mt-1">Pay in cash when your order arrives. No online payment is taken.</p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  {PAYMENT_OPTIONS.map((opt) => {
                    const selected = paymentMethod === opt.method;
                    return (
                      <label
                        key={opt.method}
                        className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                          selected
                            ? 'border-brand-green bg-brand-green-soft'
                            : 'border-brand-border bg-brand-cream hover:border-brand-ink/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="paymentMethod"
                            checked={selected}
                            onChange={() => setPaymentMethod(opt.method)}
                            className="accent-brand-green w-4 h-4"
                          />
                          <div>
                            <p className="text-sm font-semibold text-brand-ink">{opt.method}</p>
                            <p className="text-xs text-brand-muted">{opt.note}</p>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${opt.accent}`}>
                          {opt.method.split(' ')[0]}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <p className="text-xs text-brand-muted flex items-center gap-1.5 pt-1">
                  <Lock className="w-3.5 h-3.5 text-brand-green shrink-0" />
                  No PIN or OTP will be requested. Pressing confirm completes a simulated order only.
                </p>
              </>
            )}
          </section>
        </div>

        <aside className="lg:col-span-5 ui-card p-5 sm:p-6 space-y-4 lg:sticky lg:top-20">
          <h2 className="font-display font-bold text-lg text-brand-ink">Order review</h2>

          <div className="divide-y divide-brand-border max-h-72 overflow-y-auto pr-1">
            {detailedItems.map(({ product, quantity, agreedPrice }) => {
              const unitPrice = agreedPrice ?? product.price;
              return (
                <div key={product.id} className="py-3 flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-brand-ink break-anywhere line-clamp-2">{product.title}</p>
                    <p className="text-xs text-brand-muted">
                      Size {product.size} · Qty {quantity} · {product.location}
                    </p>
                    {agreedPrice !== undefined && (
                      <p className="text-[11px] font-semibold text-brand-green inline-flex items-center gap-1 mt-0.5">
                        <Handshake className="w-3 h-3" />
                        Agreed offer price (Asking: {formatCedi(product.price)})
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-semibold text-brand-ink tabular-nums block">
                      {formatCedi(unitPrice * quantity)}
                    </span>
                    {agreedPrice !== undefined && (
                      <span className="text-[11px] text-brand-muted line-through tabular-nums">
                        {formatCedi(product.price * quantity)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-brand-border space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-brand-muted">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatCedi(checkoutSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-brand-muted">
                {fulfillmentMode === 'pickup' ? 'Local pickup' : 'Rider delivery'}
              </span>
              <span className="font-semibold tabular-nums">
                {deliveryFee === 0 ? 'Free' : formatCedi(deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-brand-border text-base font-display font-bold text-brand-ink">
              <span>{isSupabaseCheckout ? 'Total due on delivery' : 'Total due (Simulated)'}</span>
              <span className="tabular-nums text-brand-green">{formatCedi(total)}</span>
            </div>
          </div>

          {isSupabaseCheckout && (
            <label className="flex items-start gap-2.5 text-xs text-brand-ink cursor-pointer">
              <input
                type="checkbox"
                checked={hasConfirmedDetails}
                onChange={(event) =>
                  setConfirmedDetailsKey(event.target.checked ? checkoutConfirmationKey : null)
                }
                className="mt-0.5 accent-brand-green"
              />
              <span>I confirm these delivery details and will pay {formatCedi(total)} in cash on delivery.</span>
            </label>
          )}
          {errors.confirmation && <p role="alert" className="text-xs text-brand-danger">{errors.confirmation}</p>}
          {errors.account && (
            <p role="alert" className="text-xs text-brand-danger">
              {errors.account} <Link to="/login" className="font-semibold underline">Sign in</Link>
            </p>
          )}
          {errors.offer && <p role="alert" className="text-xs text-brand-danger">{errors.offer}</p>}
          {errors.items && <p role="alert" className="text-xs text-brand-danger">{errors.items}</p>}
          {checkoutAttemptMismatch && firebaseUser && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(
                  'A previous order attempt may already have succeeded. Starting a new attempt can create a second order if so. Continue?'
                )) {
                  return;
                }
                saveNewCheckoutAttempt(
                  window.localStorage,
                  firebaseUser.uid,
                  checkoutRequestFingerprint,
                  {
                    customerName,
                    phone,
                    deliveryLocation,
                    deliveryAddress,
                    deliveryInstructions,
                  }
                );
                setCheckoutAttemptMismatch(false);
                setErrors({});
              }}
              className="text-xs font-semibold text-brand-danger underline cursor-pointer"
            >
              Start a new checkout attempt
            </button>
          )}
          {errors.submit && <p role="alert" className="text-xs text-brand-danger">{errors.submit}</p>}
          <button
            type="submit"
            disabled={isSubmitting || (isSupabaseCheckout && authLoading)}
            className="ui-btn-primary w-full min-h-[48px]"
          >
            {isSubmitting
              ? 'Placing order…'
              : isSupabaseCheckout
                ? `Place COD order · ${formatCedi(total)}`
                : `Confirm demo order · ${formatCedi(total)}`}
          </button>
          <p className="text-[11px] text-brand-muted text-center leading-relaxed">
            By placing this {isSupabaseCheckout ? 'order' : 'demo order'}, you can review our{' '}
            <Link to="/buyer-policy" className="text-brand-green font-semibold hover:underline">
              Buyer Policy
            </Link>{' '}
            and{' '}
            <Link to="/returns" className="text-brand-green font-semibold hover:underline">
              Returns &amp; Refunds Policy
            </Link>
            .
          </p>
        </aside>
      </form>

      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-brand-surface/95 backdrop-blur border-t border-brand-border px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] text-brand-muted block leading-tight">
            {isSupabaseCheckout ? 'Due on delivery' : 'Order total'}
          </span>
          <span className="font-display font-bold text-base text-brand-green tabular-nums">
            {formatCedi(total)}
          </span>
        </div>
        <button
          type="submit"
          form="checkout-form"
          disabled={isSubmitting || (isSupabaseCheckout && authLoading)}
          className="ui-btn-primary px-5 min-h-[44px] shrink-0"
        >
          {isSubmitting
            ? 'Placing…'
            : isSupabaseCheckout
              ? 'Place COD order'
              : 'Confirm order'}
        </button>
      </div>
    </div>
  );
}

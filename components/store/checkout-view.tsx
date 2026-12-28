'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Banknote, Package, ShoppingBag, Truck } from 'lucide-react'

import { cn } from '@/lib/utils'
import { GH_REGIONS, formatPrice, formatSize } from '@/lib/format'
import type { Address, FulfilmentMethod } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button, textLinkClass } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Field, SelectShell, inputClass, selectClass, textareaClass } from '@/components/ui-kit/field'
import { Skeleton } from '@/components/ui-kit/skeleton'

type FormValues = {
  name: string
  phone: string
  fulfilment: FulfilmentMethod
  line1: string
  landmark: string
  city: string
  region: string
  pickupPoint: string
  note: string
}

type FormErrors = Partial<
  Record<'name' | 'phone' | 'line1' | 'city' | 'region' | 'pickupPoint', string>
>

export function CheckoutView() {
  const { state, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()

  const session = state.session
  const settings = state.settings
  const customer =
    session?.role === 'customer'
      ? state.customers.find((entry) => entry.id === session.id)
      : undefined
  const isCustomer = session?.role === 'customer'
  const defaultAddress = isCustomer
    ? (state.addresses.find((address) => address.isDefault) ?? state.addresses[0])
    : undefined

  const [values, setValues] = useState<FormValues>({
    name: session?.name ?? '',
    phone: '',
    fulfilment: 'delivery',
    line1: '',
    landmark: '',
    city: 'Accra',
    region: 'Greater Accra',
    pickupPoint: settings.pickupPoints[0] ?? 'Kantamanto Market, Accra',
    note: '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  // Prefill once the demo session and addresses have hydrated from storage.
  useEffect(() => {
    if (!hydrated) return
    setValues((current) => ({
      ...current,
      name: current.name || session?.name || '',
      phone: current.phone || customer?.phone || '',
      line1: current.line1 || defaultAddress?.line1 || '',
      landmark: current.landmark || defaultAddress?.landmark || '',
      city: current.city || defaultAddress?.city || 'Accra',
      region: current.region || defaultAddress?.region || 'Greater Accra',
      pickupPoint: current.pickupPoint || settings.pickupPoints[0] || '',
    }))
    // Only re-run when hydration completes; later edits belong to the shopper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  const lines = state.cart
    .map((item) => {
      const product = state.products.find((entry) => entry.id === item.productId)
      return product ? { item, product } : null
    })
    .filter((line): line is NonNullable<typeof line> => Boolean(line))

  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.item.quantity, 0)
  const deliveryFee =
    values.fulfilment === 'pickup' || subtotal >= settings.freeDeliveryOver
      ? 0
      : settings.deliveryFee
  const total = subtotal + deliveryFee
  const hasStockIssue = lines.some((line) => line.product.stock < line.item.quantity)

  function setField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (key in errors) {
      setErrors((current) => {
        const next = { ...current }
        delete next[key as keyof FormErrors]
        return next
      })
    }
  }

  function applyAddress(address: Address) {
    setValues((current) => ({
      ...current,
      line1: address.line1,
      landmark: address.landmark ?? '',
      city: address.city,
      region: address.region,
    }))
    setErrors((current) => ({ ...current, line1: undefined, city: undefined, region: undefined }))
  }

  function validate(): FormErrors {
    const next: FormErrors = {}
    if (values.name.trim().length < 2) next.name = 'Enter the name of the person receiving the order.'
    if (!/^[+0-9 ()-]{9,}$/.test(values.phone.trim())) {
      next.phone = 'Enter a phone number the rider can call.'
    }
    if (values.fulfilment === 'delivery') {
      if (values.line1.trim().length < 4) next.line1 = 'Enter the street address or house number.'
      if (values.city.trim().length < 2) next.city = 'Enter the town or city.'
      if (!values.region.trim()) next.region = 'Choose the region.'
    } else if (!values.pickupPoint.trim()) {
      next.pickupPoint = 'Choose a pick-up point.'
    }
    return next
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      toast('Check the highlighted fields before placing your order.', 'error')
      return
    }
    if (hasStockIssue) {
      toast('Some quantities exceed what is left. Update your cart first.', 'error')
      return
    }

    setSubmitting(true)
    try {
      const order = await backend.placeOrder({
        customerName: values.name,
        phone: values.phone,
        fulfilment: values.fulfilment,
        address:
          values.fulfilment === 'delivery'
            ? {
                line1: values.line1,
                landmark: values.landmark || undefined,
                city: values.city,
                region: values.region,
              }
            : undefined,
        pickupPoint: values.fulfilment === 'pickup' ? values.pickupPoint : undefined,
        note: values.note || undefined,
      })
      toast(`Order ${order.id} placed — pay cash on delivery`)
      router.push(`/checkout/success/${order.id}`)
    } catch (error) {
      toast(
        error instanceof Error ? error.message : 'Could not place your order. Please try again.',
        'error',
      )
      setSubmitting(false)
    }
  }

  if (lines.length === 0) {
    if (!hydrated) {
      return (
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-busy="true">
          <Skeleton className="h-9 w-56 rounded-lg" />
          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <Skeleton className="h-80 w-full rounded-xl" />
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
        </div>
      )
    }
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Checkout
        </h1>
        <EmptyState
          icon={ShoppingBag}
          title="Nothing to check out yet"
          description="Add a piece to your cart and come back — paying in cash on delivery only takes a minute."
          className="mt-6"
          action={
            <Link href="/shop" className="inline-flex h-11 items-center justify-center rounded-lg border-2 border-line bg-inverse px-4 text-sm font-extrabold text-inverse-foreground shadow-hard-sm">
              Shop new arrivals
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Cash on delivery
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Checkout
        </h1>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">
          {lines.length} {lines.length === 1 ? 'piece' : 'pieces'} · no online payment needed
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      >
        <div className="space-y-5">
          <section
            aria-labelledby="checkout-contact-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="checkout-contact-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              1. Contact details
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="checkout-name" error={errors.name} errorId="checkout-name-error">
                <input
                  id="checkout-name"
                  autoComplete="name"
                  value={values.name}
                  onChange={(event) => setField('name', event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'checkout-name-error' : undefined}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Phone number"
                htmlFor="checkout-phone"
                error={errors.phone}
                errorId="checkout-phone-error"
                hint="The rider calls this number on delivery."
              >
                <input
                  id="checkout-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+233 24 000 0000"
                  value={values.phone}
                  onChange={(event) => setField('phone', event.target.value)}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={
                    errors.phone ? 'checkout-phone-error' : 'checkout-phone-hint'
                  }
                  className={inputClass}
                />
              </Field>
            </div>
            {!session && (
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                Checking out as a guest.{' '}
                <Link href="/sign-in?next=/checkout" className={textLinkClass}>
                  Sign in
                </Link>{' '}
                to keep this order in your account.
              </p>
            )}
          </section>

          <section
            aria-labelledby="checkout-delivery-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="checkout-delivery-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              2. Delivery or pick-up
            </h2>

            <fieldset className="mt-4">
              <legend className="sr-only">Choose delivery or pick-up</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['delivery', 'pickup'] as const).map((option) => {
                  const active = values.fulfilment === option
                  const Icon = option === 'delivery' ? Truck : Package
                  return (
                    <label
                      key={option}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-lg border-2 p-3.5 transition-colors',
                        active
                          ? 'border-line bg-gold text-ink'
                          : 'border-line/20 hover:border-line/50',
                      )}
                    >
                      <input
                        type="radio"
                        name="fulfilment"
                        value={option}
                        checked={active}
                        onChange={() => setField('fulfilment', option)}
                        className="mt-1 size-4 accent-[var(--ink)]"
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-extrabold">
                          <Icon className="size-4" aria-hidden="true" />
                          {option === 'delivery' ? 'Delivery' : 'Pick-up'}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block text-xs font-semibold',
                            active ? 'text-ink/80' : 'text-muted-foreground',
                          )}
                        >
                          {option === 'delivery'
                            ? `${formatPrice(settings.deliveryFee)} · free over ${formatPrice(settings.freeDeliveryOver)}`
                            : 'Free · Kantamanto Market or Adum'}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {values.fulfilment === 'delivery' ? (
              <>
                {isCustomer && state.addresses.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                      Saved addresses
                    </span>
                    {state.addresses.map((address) => (
                      <button
                        key={address.id}
                        type="button"
                        onClick={() => applyAddress(address)}
                        className="rounded-full border-2 border-line bg-surface px-3 py-1 text-xs font-bold transition-colors hover:bg-gold hover:text-ink"
                      >
                        Use {address.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Street address or house number"
                    htmlFor="checkout-line1"
                    error={errors.line1}
                    errorId="checkout-line1-error"
                    className="sm:col-span-2"
                  >
                    <input
                      id="checkout-line1"
                      autoComplete="address-line1"
                      value={values.line1}
                      onChange={(event) => setField('line1', event.target.value)}
                      placeholder="e.g. House 14, Palm Grove Avenue, East Legon"
                      aria-invalid={Boolean(errors.line1)}
                      aria-describedby={errors.line1 ? 'checkout-line1-error' : undefined}
                      className={inputClass}
                    />
                  </Field>
                  <Field
                    label="Landmark"
                    htmlFor="checkout-landmark"
                    optional
                    hint="Helps the rider find you faster."
                    className="sm:col-span-2"
                  >
                    <input
                      id="checkout-landmark"
                      value={values.landmark}
                      onChange={(event) => setField('landmark', event.target.value)}
                      placeholder="e.g. Behind Melcom, East Legon"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Town or city" htmlFor="checkout-city" error={errors.city} errorId="checkout-city-error">
                    <input
                      id="checkout-city"
                      autoComplete="address-level2"
                      value={values.city}
                      onChange={(event) => setField('city', event.target.value)}
                      aria-invalid={Boolean(errors.city)}
                      aria-describedby={errors.city ? 'checkout-city-error' : undefined}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Region" htmlFor="checkout-region" error={errors.region} errorId="checkout-region-error">
                    <SelectShell>
                      <select
                        id="checkout-region"
                        value={values.region}
                        onChange={(event) => setField('region', event.target.value)}
                        aria-invalid={Boolean(errors.region)}
                        aria-describedby={errors.region ? 'checkout-region-error' : undefined}
                        className={selectClass}
                      >
                        {GH_REGIONS.map((region) => (
                          <option key={region} value={region}>
                            {region}
                          </option>
                        ))}
                      </select>
                    </SelectShell>
                  </Field>
                </div>
              </>
            ) : (
              <div className="mt-4">
                <Field
                  label="Pick-up point"
                  htmlFor="checkout-pickup"
                  error={errors.pickupPoint}
                  errorId="checkout-pickup-error"
                  hint="Free. We message you when your order is ready to collect."
                >
                  <SelectShell>
                    <select
                      id="checkout-pickup"
                      value={values.pickupPoint}
                      onChange={(event) => setField('pickupPoint', event.target.value)}
                      aria-invalid={Boolean(errors.pickupPoint)}
                      aria-describedby={
                        errors.pickupPoint ? 'checkout-pickup-error' : 'checkout-pickup-hint'
                      }
                      className={selectClass}
                    >
                      {settings.pickupPoints.map((point) => (
                        <option key={point} value={point}>
                          {point}
                        </option>
                      ))}
                    </select>
                  </SelectShell>
                </Field>
                <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                  {settings.hours}. Pay in cash when you collect.
                </p>
              </div>
            )}

            <Field label="Order note" htmlFor="checkout-note" optional className="mt-4">
              <textarea
                id="checkout-note"
                value={values.note}
                onChange={(event) => setField('note', event.target.value)}
                placeholder="e.g. Please call before delivery."
                className={textareaClass}
              />
            </Field>
          </section>

          <section
            aria-labelledby="checkout-payment-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="checkout-payment-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              3. Payment
            </h2>
            <div className="mt-4 flex items-start gap-3 rounded-lg border-2 border-line bg-surface-raised p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-line bg-gold text-ink">
                <Banknote className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
                  Cash on delivery
                  <span className="rounded-md border-2 border-line px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em]">
                    Only payment method
                  </span>
                </p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                  Pay the rider when your order arrives, or pay in cash when you collect from a
                  pick-up point. No card, Mobile Money or online payment is collected here.
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs font-semibold leading-relaxed text-muted-foreground">
              Payment status is tracked separately from delivery. Your order stays{' '}
              <strong className="text-foreground">Unpaid · cash on delivery</strong> until it is
              handed over.
            </p>
          </section>
        </div>

        <aside
          aria-labelledby="checkout-summary-heading"
          className="rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm lg:sticky lg:top-36"
        >
          <h2
            id="checkout-summary-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Order summary
          </h2>

          <ul className="mt-4 space-y-3">
            {lines.map(({ item, product }) => (
              <li key={product.id} className="flex items-start gap-3">
                <span className="relative block h-16 w-13 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                  <Image src={product.image} alt="" fill sizes="52px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{product.name}</span>
                  <span className="block text-xs font-semibold text-muted-foreground">
                    {formatSize(product.size)} · Qty {item.quantity}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-extrabold tabular-nums">
                  {formatPrice(product.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-2 border-t-2 border-line/10 pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">Subtotal</dt>
              <dd className="font-extrabold tabular-nums">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">
                {values.fulfilment === 'pickup' ? 'Pick-up' : 'Delivery'}
              </dt>
              <dd className="font-extrabold tabular-nums">
                {deliveryFee === 0 ? 'Free' : formatPrice(deliveryFee)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t-2 border-line/10 pt-3">
              <dt className="font-display text-lg font-extrabold">Total due in cash</dt>
              <dd className="font-display text-xl font-extrabold tabular-nums">
                {formatPrice(total)}
              </dd>
            </div>
          </dl>

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={submitting || hasStockIssue}>
            {submitting ? 'Placing order…' : `Place order · ${formatPrice(total)}`}
          </Button>

          {hasStockIssue && (
            <p className="mt-2 text-sm font-bold text-red-text">
              Some quantities exceed what is left.{' '}
              <Link href="/cart" className="underline">
                Update your cart
              </Link>
              .
            </p>
          )}

          <p className="mt-3 text-xs font-semibold leading-relaxed text-muted-foreground">
            Demo checkout — this places a sample order in this browser. No real payment is taken.
          </p>
          <p className="mt-2 flex items-start gap-2 text-xs font-medium leading-relaxed text-muted-foreground">
            <Banknote className="mt-0.5 size-3.5 shrink-0 text-green-text" aria-hidden="true" />
            Cash on delivery only.
          </p>

          <Link
            href="/cart"
            className="mt-4 inline-flex text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            Back to cart
          </Link>
        </aside>
      </form>
    </div>
  )
}

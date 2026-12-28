'use client'

import { useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'

import type { StoreSettings } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button } from '@/components/ui-kit/button'
import { Field, inputClass, textareaClass } from '@/components/ui-kit/field'
import { PageHeading } from './page-heading'

type FormValues = {
  name: string
  tagline: string
  email: string
  phone: string
  hours: string
  supportHours: string
  announcement: string
  deliveryFee: string
  freeDeliveryOver: string
  pickupPoints: string
  deliveryInfo: string
  returnsPolicy: string
}

function toForm(settings: StoreSettings): FormValues {
  return {
    name: settings.name,
    tagline: settings.tagline,
    email: settings.email,
    phone: settings.phone,
    hours: settings.hours,
    supportHours: settings.supportHours,
    announcement: settings.announcement,
    deliveryFee: String(settings.deliveryFee),
    freeDeliveryOver: String(settings.freeDeliveryOver),
    pickupPoints: settings.pickupPoints.join('\n'),
    deliveryInfo: settings.deliveryInfo,
    returnsPolicy: settings.returnsPolicy,
  }
}

export function StoreSettingsForm({ scope }: { scope: 'owner' | 'admin' }) {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const settings = state.settings
  const [values, setValues] = useState<FormValues>(() => toForm(settings))
  const [error, setError] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)

  function setField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (error) setError(undefined)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const pickupPoints = values.pickupPoints
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (pickupPoints.length === 0) {
      setError('Add at least one pick-up point (one per line).')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      setError('Enter a valid support email address.')
      return
    }
    if (values.name.trim().length < 2) {
      setError('The store name needs at least two characters.')
      return
    }

    setSaving(true)
    try {
      await backend.updateSettings({
        name: values.name.trim(),
        tagline: values.tagline.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        hours: values.hours.trim(),
        supportHours: values.supportHours.trim(),
        announcement: values.announcement.trim(),
        deliveryFee: Number(values.deliveryFee),
        freeDeliveryOver: Number(values.freeDeliveryOver),
        pickupPoints,
        deliveryInfo: values.deliveryInfo.trim(),
        returnsPolicy: values.returnsPolicy.trim(),
      })
      toast('Store settings saved — the shopfront is updated')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save the store settings.'
      setError(message)
      toast(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow={scope === 'admin' ? 'Store settings' : 'Store settings'}
        title="Store information & policies"
        description="Name, contact details, delivery fees, pick-up points and policies. Changes update the shopfront, checkout totals and footer immediately in this demo."
      />

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        {error && (
          <p
            role="alert"
            className="rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3.5 text-sm font-bold text-red-text"
          >
            {error}
          </p>
        )}

        <section
          aria-labelledby="settings-store-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-store-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Store details
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Store name" htmlFor="store-name">
              <input
                id="store-name"
                value={values.name}
                onChange={(event) => setField('name', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Tagline" htmlFor="store-tagline">
              <input
                id="store-tagline"
                value={values.tagline}
                onChange={(event) => setField('tagline', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Support email" htmlFor="store-email">
              <input
                id="store-email"
                type="email"
                value={values.email}
                onChange={(event) => setField('email', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Support phone" htmlFor="store-phone">
              <input
                id="store-phone"
                type="tel"
                value={values.phone}
                onChange={(event) => setField('phone', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Opening hours" htmlFor="store-hours">
              <input
                id="store-hours"
                value={values.hours}
                onChange={(event) => setField('hours', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Support hours" htmlFor="store-support">
              <input
                id="store-support"
                value={values.supportHours}
                onChange={(event) => setField('supportHours', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Announcement bar"
              htmlFor="store-announcement"
              hint="Shown at the very top of every shop page."
              className="sm:col-span-2"
            >
              <input
                id="store-announcement"
                value={values.announcement}
                onChange={(event) => setField('announcement', event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        <section
          aria-labelledby="settings-delivery-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-delivery-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Delivery &amp; pick-up
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Delivery fee (GH₵)" htmlFor="store-delivery-fee">
              <input
                id="store-delivery-fee"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values.deliveryFee}
                onChange={(event) => setField('deliveryFee', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Free delivery over (GH₵)"
              htmlFor="store-free-over"
              hint="Set 0 to never offer free delivery."
            >
              <input
                id="store-free-over"
                type="number"
                inputMode="numeric"
                min={0}
                step={10}
                value={values.freeDeliveryOver}
                onChange={(event) => setField('freeDeliveryOver', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Pick-up points"
              htmlFor="store-pickups"
              hint="One per line. Shown at checkout, in the footer and on the help page."
              className="sm:col-span-2"
            >
              <textarea
                id="store-pickups"
                value={values.pickupPoints}
                onChange={(event) => setField('pickupPoints', event.target.value)}
                className={textareaClass}
              />
            </Field>
            <Field label="Delivery information" htmlFor="store-delivery-info" className="sm:col-span-2">
              <textarea
                id="store-delivery-info"
                value={values.deliveryInfo}
                onChange={(event) => setField('deliveryInfo', event.target.value)}
                className={`${textareaClass} min-h-28`}
              />
            </Field>
          </div>
        </section>

        <section
          aria-labelledby="settings-policy-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-policy-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Returns policy
          </h2>
          <Field
            label="What customers are told"
            htmlFor="store-returns"
            className="mt-4"
            hint="Plain language works best. Include how quickly a customer should get in touch."
          >
            <textarea
              id="store-returns"
              value={values.returnsPolicy}
              onChange={(event) => setField('returnsPolicy', event.target.value)}
              className={`${textareaClass} min-h-28`}
            />
          </Field>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="size-4" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save settings'}
          </Button>
          <Button
            variant="outline"
            size="lg"
            onClick={() => {
              setValues(toForm(settings))
              setError(undefined)
            }}
            disabled={saving}
          >
            Undo changes
          </Button>
        </div>

        <p className="text-xs font-semibold text-muted-foreground">
          Demo settings — kept in this browser and applied live across the shopfront, checkout and
          footer. Production stores these values in Supabase behind the owner/admin authorisation.
        </p>
      </form>

      {scope === 'admin' && (
        <section
          aria-labelledby="settings-platform-heading"
          className="mt-6 rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-platform-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Platform facts
          </h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border-2 border-line/15 bg-surface-raised p-3.5">
              <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                Payments
              </dt>
              <dd className="mt-1 font-semibold leading-relaxed">
                Cash on delivery only. No card, Mobile Money or online gateways are integrated.
              </dd>
            </div>
            <div className="rounded-lg border-2 border-line/15 bg-surface-raised p-3.5">
              <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                Currency &amp; locale
              </dt>
              <dd className="mt-1 font-semibold leading-relaxed">
                Ghana Cedis (GH₵), Africa/Accra time, prices with no decimals.
              </dd>
            </div>
            <div className="rounded-lg border-2 border-line/15 bg-surface-raised p-3.5">
              <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                Authentication &amp; data (production)
              </dt>
              <dd className="mt-1 font-semibold leading-relaxed">
                Existing Firebase Authentication for sign-in; Supabase PostgreSQL with RLS for
                products, orders, offers, messaging and notifications. This demo persists in the
                browser only.
              </dd>
            </div>
            <div className="rounded-lg border-2 border-line/15 bg-surface-raised p-3.5">
              <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                Media (production)
              </dt>
              <dd className="mt-1 font-semibold leading-relaxed">
                Product photos are served from Cloudflare R2 through the existing media worker.
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  )
}

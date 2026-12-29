import type { StoreSettings } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { PageHeading } from './page-heading'

function ReadOnlyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border-2 border-line/15 bg-surface-raised p-3.5">
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-line text-sm font-semibold leading-relaxed">{value}</dd>
    </div>
  )
}

function settingsRows(settings: StoreSettings) {
  return [
    { label: 'Store name', value: settings.name },
    { label: 'Tagline', value: settings.tagline },
    { label: 'Support email', value: settings.email },
    { label: 'Support phone', value: settings.phone },
    { label: 'Opening hours', value: settings.hours },
    { label: 'Support hours', value: settings.supportHours },
    { label: 'Delivery fee', value: `GH₵ ${settings.deliveryFee}` },
    { label: 'Free delivery threshold', value: `GH₵ ${settings.freeDeliveryOver}` },
    { label: 'Delivery information', value: settings.deliveryInfo },
    { label: 'Returns policy', value: settings.returnsPolicy },
  ]
}

/**
 * Store settings are fixed backend rules (server-authoritative COD delivery).
 * There is no settings mutation API, so this page is intentionally read-only.
 */
export function StoreSettingsForm({ scope }: { scope: 'owner' | 'admin' }) {
  const { state } = useMarketplace()
  const settings = state.settings
  const rows = settingsRows(settings)

  return (
    <div>
      <PageHeading
        eyebrow="Store settings"
        title="Store information & policies"
        description="The delivery fee, free-delivery threshold and store details are server-authoritative backend rules. They are shown here for reference and cannot be edited from the client."
      />

      <div
        role="note"
        className="mt-5 rounded-lg border-2 border-dashed border-line/40 bg-surface-raised p-3.5 text-sm font-semibold leading-relaxed"
      >
        Store settings are read-only. Contact the platform administrator to change delivery rules
        or store details.
      </div>

      <section
        aria-labelledby="settings-store-heading"
        className="mt-5 rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
      >
        <h2
          id="settings-store-heading"
          className="font-display text-xl font-extrabold tracking-[-0.01em]"
        >
          Current store configuration
        </h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {rows.map((row) => (
            <ReadOnlyRow key={row.label} label={row.label} value={row.value} />
          ))}
        </dl>
      </section>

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
            <ReadOnlyRow
              label="Payments"
              value="Cash on delivery only. No card, Mobile Money or online gateways are integrated."
            />
            <ReadOnlyRow
              label="Currency & locale"
              value="Ghana Cedis (GH₵), Africa/Accra time, prices stored in integer pesewas."
            />
            <ReadOnlyRow
              label="Authentication & data"
              value="Firebase Authentication for sign-in; Supabase PostgreSQL with RLS for products, orders, offers, messaging and notifications."
            />
            <ReadOnlyRow
              label="Media"
              value="Product photos are served from Cloudflare R2 through the existing media worker."
            />
          </dl>
        </section>
      )}
    </div>
  )
}

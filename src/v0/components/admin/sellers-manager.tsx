
import Link from '@/v0/shims/link'
import { Lock, ShieldCheck } from 'lucide-react'

import { formatDate } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { Pill } from '@/v0/components/ui-kit/badge'
import { PageHeading } from '@/v0/components/dashboard/page-heading'

export function SellersManager() {
  const { state, adminData } = useMarketplace()

  return (
    <div>
      <PageHeading
        eyebrow="Seller management"
        title="Sellers"
        description="Seller records, status, authorisation visibility and inventory ownership. THRIFTED is a single-owner curated marketplace, so this structure is ready for future sellers without enabling public seller registration."
      />

      <div className="mt-5 rounded-xl border-2 border-dashed border-line/40 bg-surface-raised p-4">
        <p className="flex items-start gap-2.5 text-sm font-semibold leading-relaxed">
          <Lock className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
          <span>
            <strong className="font-extrabold">Single-owner model.</strong> Public seller
            registration and onboarding are intentionally disabled. Seller authorisation is decided
            by the backend — this dashboard shows it and never creates new seller permissions.
          </span>
        </p>
      </div>

      <div className="mt-5 overflow-x-auto rounded-xl border-2 border-line/20 bg-surface">
        <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
          <caption className="sr-only">Seller records</caption>
          <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-extrabold">Seller</th>
              <th scope="col" className="px-3 py-3 font-extrabold">Contact</th>
              <th scope="col" className="px-3 py-3 font-extrabold">Status</th>
              <th scope="col" className="px-3 py-3 font-extrabold">Authorisation</th>
              <th scope="col" className="px-3 py-3 font-extrabold">Inventory owned</th>
              <th scope="col" className="px-3 py-3 font-extrabold">Since</th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-line/10">
            {state.sellers.map((seller) => {
              const owned = adminData.products.filter((product) => product.sellerId === seller.id)
              const liveOwned = owned.filter((product) => product.published && !product.archived)
              return (
                <tr key={seller.id}>
                  <td className="px-4 py-3">
                    <span className="block font-extrabold">{seller.name}</span>
                    <span className="mt-0.5 block max-w-xs text-xs font-medium leading-relaxed text-muted-foreground">
                      {seller.note}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="block font-semibold">{seller.email || '—'}</span>
                    {seller.phone && (
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {seller.phone}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Pill
                      className={
                        seller.status === 'active'
                          ? 'border-line bg-green text-green-foreground uppercase tracking-[0.06em]'
                          : 'border-line bg-muted text-foreground uppercase tracking-[0.06em]'
                      }
                    >
                      {seller.status}
                    </Pill>
                  </td>
                  <td className="px-3 py-3">
                    {seller.authorization === 'store_owner' ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-green-text">
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        Store owner
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-muted-foreground">
                        Directory record
                      </span>
                    )}
                    <span className="mt-0.5 block text-[11px] font-semibold text-muted-foreground">
                      {seller.authorization === 'store_owner'
                        ? 'Verified by backend · not editable here'
                        : 'Authorization is only returned for your own UID'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="block font-extrabold tabular-nums">
                      {liveOwned.length} live
                    </span>
                    <span className="block text-xs font-semibold text-muted-foreground">
                      {owned.length} total listings ·{' '}
                      <Link
                        href="/admin/products"
                        className="font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                      >
                        View products
                      </Link>
                    </span>
                  </td>
                  <td className="px-3 py-3 font-semibold">{formatDate(seller.joinedAt)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
          Built for future sellers — without new permissions
        </h2>
        <p className="mt-2 max-w-3xl text-sm font-medium leading-relaxed text-muted-foreground">
          Seller records carry a status, an authorisation label and inventory ownership (products
          reference a seller by ID). That is enough structure for a future multi-seller catalogue,
          but no public registration, invitation flow or seller role is enabled here. Any future
          seller authorisation must be implemented and enforced in the backend first.
        </p>
      </div>

      <p className="mt-5 text-xs font-semibold text-muted-foreground">
        Authorisation is enforced server-side. Super admin access is verified with the Firebase UID
        and Supabase is_thrifted_admin(); seller access is verified with
        is_thrifted_authorized_seller().
      </p>
    </div>
  )
}

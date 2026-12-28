'use client'

import Link from 'next/link'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'

import { CATEGORIES, CATEGORY_LABELS } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Logo } from '@/components/brand/brand-logo'

const footerLink =
  'text-sm font-semibold text-inverse-foreground/80 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold'

export function StoreFooter() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const settings = state.settings

  return (
    <footer className="bg-inverse text-inverse-foreground">
      <div className="kente-stripes h-3" aria-hidden="true" />

      <div className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-12 md:pb-10">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <Logo tone="inverse" />
            <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-inverse-foreground/75">
              Affordable pre-loved clothing, sorted in Accra and Kumasi and sent everywhere in
              Ghana. Good clothes deserve a second outing.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm font-semibold text-inverse-foreground/85">
              <li className="flex gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                {settings.pickupPoints.join(' · ')}
              </li>
              <li className="flex gap-2.5">
                <Clock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                {settings.hours}
              </li>
              <li className="flex gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                <a href={`tel:${settings.phone.replace(/\s+/g, '')}`} className={footerLink}>
                  {settings.phone}
                </a>
              </li>
              <li className="flex gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                <a href={`mailto:${settings.email}`} className={footerLink}>
                  {settings.email}
                </a>
              </li>
            </ul>
          </div>

          <nav aria-labelledby="footer-shop-heading" className="md:col-span-2">
            <h2
              id="footer-shop-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold"
            >
              Shop
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              <li>
                <Link href="/shop" className={footerLink}>
                  All items
                </Link>
              </li>
              {CATEGORIES.map((category) => (
                <li key={category}>
                  <Link href={`/shop?category=${category}`} className={footerLink}>
                    {CATEGORY_LABELS[category]}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/saved" className={footerLink}>
                  Saved pieces
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-help-heading" className="md:col-span-3">
            <h2
              id="footer-help-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold"
            >
              Help &amp; policies
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              <li>
                <Link href="/help#buying" className={footerLink}>
                  How buying works
                </Link>
              </li>
              <li>
                <Link href="/help#delivery" className={footerLink}>
                  Delivery &amp; pick-up
                </Link>
              </li>
              <li>
                <Link href="/help#returns" className={footerLink}>
                  Returns policy
                </Link>
              </li>
              <li>
                <Link href="/help#contact" className={footerLink}>
                  Contact support
                </Link>
              </li>
              <li>
                <Link href="/help#faq" className={footerLink}>
                  Common questions
                </Link>
              </li>
            </ul>
          </nav>

          <div className="md:col-span-3">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold">
              Your account
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {session?.role === 'admin' ? (
                <li>
                  <Link href="/admin" className={footerLink}>
                    Super admin dashboard
                  </Link>
                </li>
              ) : session?.role === 'owner' ? (
                <li>
                  <Link href="/owner" className={footerLink}>
                    Store owner dashboard
                  </Link>
                </li>
              ) : (
                <li>
                  <Link href={session ? '/account' : '/sign-in'} className={footerLink}>
                    {session ? 'My account' : 'Sign in'}
                  </Link>
                </li>
              )}
              <li>
                <Link href="/account/orders" className={footerLink}>
                  Track an order
                </Link>
              </li>
              <li>
                <Link href="/account/messages" className={footerLink}>
                  Messages with the store
                </Link>
              </li>
              <li>
                <Link href="/account/offers" className={footerLink}>
                  Your offers
                </Link>
              </li>
              <li>
                <Link href="/help#delivery" className={footerLink}>
                  Cash on delivery
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t-2 border-inverse-foreground/15 pt-5 text-xs font-semibold text-inverse-foreground/70 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 THRIFTED Ghana · All prices in Ghana Cedis (GH₵)</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Demo storefront — sample data, cash on delivery only.</span>
            <button
              type="button"
              onClick={() => {
                backend.resetDemo()
                toast('Demo data reset to the starting point', 'info')
              }}
              className="underline decoration-1 underline-offset-4 hover:text-gold focus-visible:outline-gold"
            >
              Reset demo data
            </button>
          </p>
        </div>
      </div>
    </footer>
  )
}

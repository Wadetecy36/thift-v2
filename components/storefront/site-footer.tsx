'use client'

import { Clock, MapPin } from 'lucide-react'

import { CATEGORY_TILES } from '@/components/storefront/categories'
import { Logo } from '@/components/storefront/logo'
import { useStorefront } from '@/components/storefront/storefront-context'

export function SiteFooter() {
  const { chooseCategory, openSell } = useStorefront()

  return (
    <footer className="bg-ink text-paper">
      <div className="kente-stripes h-3" aria-hidden="true" />

      <div className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-12 md:pb-10">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <Logo tone="paper" />
            <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-paper/75">
              Affordable pre-loved clothing, sorted in Accra and Kumasi and sent everywhere in
              Ghana. Good clothes deserve a second outing.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm font-semibold text-paper/85">
              <li className="flex gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                Kantamanto Market, Accra · Adum, Kumasi
              </li>
              <li className="flex gap-2.5">
                <Clock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                Open Mon–Sat, 7am – 6pm
              </li>
            </ul>
          </div>

          <nav aria-labelledby="footer-shop-heading" className="md:col-span-3">
            <h2
              id="footer-shop-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold"
            >
              Shop
            </h2>
            <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold">
              {CATEGORY_TILES.map((tile) => (
                <li key={tile.id}>
                  <button
                    type="button"
                    onClick={() => chooseCategory(tile.id)}
                    className="text-paper/85 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold"
                  >
                    {tile.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-help-heading" className="md:col-span-2">
            <h2
              id="footer-help-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold"
            >
              Buying &amp; selling
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm font-semibold">
              <li>
                <a
                  href="#how-it-works"
                  className="text-paper/85 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold"
                >
                  How buying works
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  className="text-paper/85 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold"
                >
                  Delivery &amp; pick-up
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openSell}
                  className="text-paper/85 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold"
                >
                  Sell on THRIFTED
                </button>
              </li>
              <li>
                <a
                  href="mailto:hello@thrifted.gh"
                  className="text-paper/85 underline-offset-4 transition-colors hover:text-gold hover:underline focus-visible:outline-gold"
                >
                  Talk to us
                </a>
              </li>
            </ul>
          </nav>

          <div className="md:col-span-3">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-gold">
              Pay your way
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm font-medium text-paper/80">
              <li>Mobile Money (MTN, Telecel, AT)</li>
              <li>Visa &amp; Mastercard</li>
              <li>Cash on pick-up</li>
            </ul>
            <p className="mt-4 text-sm font-semibold text-paper/85">
              Nationwide delivery from GH₵ 15. Free pick-up in Accra &amp; Kumasi.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-1.5 border-t-2 border-paper/15 pt-5 text-xs font-semibold text-paper/65 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 THRIFTED Ghana · All prices in Ghana Cedis (GH₵)</p>
          <p>Made in Accra. Good clothes, second time round.</p>
        </div>
      </div>
    </footer>
  )
}

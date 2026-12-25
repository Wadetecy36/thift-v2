'use client'

import { CategoryTiles } from '@/components/storefront/category-tiles'
import { FeaturedCollection } from '@/components/storefront/featured-collection'
import { Hero } from '@/components/storefront/hero'
import { HowItWorks } from '@/components/storefront/how-it-works'
import { MobileMenu } from '@/components/storefront/mobile-menu'
import { MobileTabBar } from '@/components/storefront/mobile-tab-bar'
import { NewArrivals } from '@/components/storefront/new-arrivals'
import { QuickViewDialog } from '@/components/storefront/quick-view-dialog'
import { SavedDrawer } from '@/components/storefront/saved-drawer'
import { SellBand } from '@/components/storefront/sell-band'
import { SellDialog } from '@/components/storefront/sell-dialog'
import { SiteFooter } from '@/components/storefront/site-footer'
import { SiteHeader } from '@/components/storefront/site-header'
import { StorefrontProvider } from '@/components/storefront/storefront-context'

export function Storefront() {
  return (
    <StorefrontProvider>
      <div id="top" className="flex min-h-dvh flex-col bg-paper text-ink">
        <a
          href="#new-arrivals"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:border-2 focus:border-ink focus:bg-gold focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-ink"
        >
          Skip to new arrivals
        </a>

        <SiteHeader />

        <main className="flex-1 pb-20 md:pb-0">
          <Hero />
          <CategoryTiles />
          <NewArrivals />
          <FeaturedCollection />
          <HowItWorks />
          <SellBand />
        </main>

        <SiteFooter />
        <MobileTabBar />

        <QuickViewDialog />
        <SavedDrawer />
        <SellDialog />
        <MobileMenu />
      </div>
    </StorefrontProvider>
  )
}

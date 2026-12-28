'use client'

import type { ReactNode } from 'react'

import { MobileMenu } from './mobile-menu'
import { MobileTabBar } from './mobile-tab-bar'
import { SellDialog } from './sell-dialog'
import { StoreChromeProvider } from './store-chrome'
import { StoreFooter } from './store-footer'
import { StoreHeader } from './store-header'

export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <StoreChromeProvider>
      <div id="top" className="flex min-h-dvh flex-col bg-background text-foreground">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:border-2 focus:border-line focus:bg-gold focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-ink"
        >
          Skip to content
        </a>
        <StoreHeader />
        <main id="main" className="flex-1 pb-20 md:pb-0">
          {children}
        </main>
        <StoreFooter />
        <MobileTabBar />
        <SellDialog />
        <MobileMenu />
      </div>
    </StoreChromeProvider>
  )
}

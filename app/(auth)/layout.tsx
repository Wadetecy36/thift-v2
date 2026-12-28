import type { ReactNode } from 'react'
import Link from 'next/link'

import { Logo } from '@/components/brand/brand-logo'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
        <Link
          href="/"
          className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          Back to the shop
        </Link>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-4 sm:px-6 sm:py-8">{children}</main>

      <footer className="border-t-2 border-line/15 px-4 py-5 text-center text-xs font-semibold text-muted-foreground">
        Demo authentication — sample data in this browser. Production sign-in uses the existing
        Firebase Authentication.
      </footer>
    </div>
  )
}

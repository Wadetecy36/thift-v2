import Link from 'next/link'
import { PackageSearch } from 'lucide-react'

import { Logo } from '@/components/brand/brand-logo'
import { buttonStyles } from '@/components/ui-kit/button'

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="max-w-md text-center">
          <span className="inline-grid size-12 place-items-center rounded-full border-2 border-line bg-gold text-ink">
            <PackageSearch className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            404 — nothing on this rail
          </p>
          <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            That page is not in the stall.
          </h1>
          <p className="mt-2 text-pretty text-[15px] font-medium leading-relaxed text-muted-foreground">
            The link may be old, or the piece may have sold. Try the catalogue or head back to the
            homepage.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/" className={buttonStyles()}>
              Back to the shop
            </Link>
            <Link href="/shop" className={buttonStyles({ variant: 'outline' })}>
              Browse all pieces
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}


import Link from '@/v0/shims/link'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowRight, Heart, LayoutGrid, LogOut, X } from 'lucide-react'

import { CATEGORIES, CATEGORY_LABELS } from '@/v0/lib/format'
import { canAccessAdmin, canAccessOwner } from '@/v0/lib/services/authorization'
import { Logo } from '@/v0/components/brand/brand-logo'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { ThemeToggle } from '@/v0/components/providers/theme-toggle'
import { useStoreChrome } from './store-chrome'

export function MobileMenu() {
  const { menuOpen, setMenuOpen } = useStoreChrome()
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session

  function close() {
    setMenuOpen(false)
  }

  return (
    <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/65 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(88vw,20rem)] flex-col overflow-y-auto border-r-2 border-line bg-surface p-5 text-foreground shadow-hard-lg transition-transform duration-300 ease-out data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
          <div className="flex items-center justify-between gap-3">
            <Logo size="sm" onClick={close} />
            <Dialog.Close
              aria-label="Close menu"
              className="grid size-10 place-items-center rounded-full border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Title className="mt-4 font-display text-xl font-extrabold tracking-[-0.02em]">
            Menu
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Browse categories, your account and store settings.
          </Dialog.Description>

          <div className="mt-5 rounded-lg border-2 border-line/20 bg-surface-raised p-3.5">
            {session ? (
              <>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                  Signed in as
                </p>
                <p className="mt-0.5 truncate font-display text-lg font-extrabold">{session.name}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Link href="/account" onClick={close} className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold">
                    My account
                  </Link>
                  {canAccessOwner(session) && (
                    <Link href="/owner" onClick={close} className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold">
                      Owner dashboard
                    </Link>
                  )}
                  {canAccessAdmin(session) && (
                    <Link href="/admin" onClick={close} className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold">
                      Super admin
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await backend.signOut()
                    toast('Signed out')
                    close()
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold text-red-text"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <p className="font-display text-lg font-extrabold">Track orders, save pieces</p>
                <p className="mt-1 text-sm font-medium text-muted-foreground">
                  Sign in to see your orders, offers and messages.
                </p>
                <div className="mt-3 flex gap-2">
                  <Link
                    href="/sign-in"
                    onClick={close}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border-2 border-line bg-inverse px-3 text-sm font-extrabold text-inverse-foreground shadow-hard-sm"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    onClick={close}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border-2 border-line bg-surface px-3 text-sm font-extrabold text-foreground shadow-hard-sm"
                  >
                    Create account
                  </Link>
                </div>
              </>
            )}
          </div>

          <nav aria-label="Shop categories" className="mt-5">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              Shop
            </p>
            <ul className="mt-2 space-y-1">
              <li>
                <Link
                  href="/shop"
                  onClick={close}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10"
                >
                  <LayoutGrid className="size-4 text-green-text" aria-hidden="true" />
                  All items
                </Link>
              </li>
              {CATEGORIES.map((category) => (
                <li key={category}>
                  <Link
                    href={`/shop?category=${encodeURIComponent(category)}`}
                    onClick={close}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10"
                  >
                    {CATEGORY_LABELS[category]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Help and account" className="mt-5 space-y-1 border-t-2 border-line/10 pt-4">
            <Link href="/saved" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10">
              <Heart className="size-4" aria-hidden="true" />
              Saved pieces
            </Link>
            <Link href="/help" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10">
              Help, delivery &amp; returns
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {canAccessOwner(session) && (
              <Link href="/owner/messages" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10">
                Store Owner inbox
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
            {canAccessAdmin(session) && (
              <Link href="/admin" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] font-extrabold hover:bg-line/10">
                THRIFTED HQ
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </nav>

          <div className="mt-auto space-y-3 pt-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-muted-foreground">Appearance</span>
              <ThemeToggle />
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

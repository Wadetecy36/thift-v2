
import Link from '@/v0/shims/link'
import { usePathname } from '@/v0/shims/navigation'
import { Lock, LogOut } from 'lucide-react'

import type { SessionUser } from '@/v0/lib/types'
import { canAccessAdmin, canAccessOwner } from '@/v0/lib/services/authorization'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'

type Scope = 'account' | 'owner' | 'admin'

const COPY: Record<
  Scope,
  {
    title: string
    body: string
    roleLabel: string
    allowed: (session: SessionUser | null) => boolean
  }
> = {
  account: {
    title: 'Sign in to your THRIFTED account',
    body: 'See your orders, offers, messages and saved pieces in one place.',
    roleLabel: 'a customer account',
    allowed: (session) => session?.role === 'customer',
  },
  owner: {
    title: 'Store owner dashboard',
    body: 'Sign in with an authorised store owner account to manage inventory, orders, offers and customer chats.',
    roleLabel: 'an authorised store owner',
    allowed: (session) => canAccessOwner(session),
  },
  admin: {
    title: 'Super admin authorisation required',
    body: 'This area is restricted to the super admin. In production the backend verifies the Firebase UID and Supabase is_thrifted_admin() on every request — this screen is only a routing guard, not the security boundary.',
    roleLabel: 'the super admin account',
    allowed: (session) => canAccessAdmin(session),
  },
}

export function AuthGate({ scope }: { scope: Scope }) {
  const {
    state,
    hydrated,
    backend,
    hasAuthenticatedUser,
    roleError,
    adminAuthState,
    sellerAuthState,
    retryRoleResolution,
  } = useMarketplace()
  const { toast } = useToast()
  const pathname = usePathname()
  const copy = COPY[scope]
  const session = state.session
  const scopeError =
    scope === 'owner'
      ? sellerAuthState.status === 'error'
        ? sellerAuthState.message
        : roleError
      : scope === 'admin'
        ? adminAuthState.status === 'error'
          ? adminAuthState.message
          : roleError
        : roleError

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-6" aria-busy="true">
        <p className="sr-only" role="status">
          Checking your session…
        </p>
        <Skeleton className="h-11 w-11 rounded-full" />
        <Skeleton className="h-7 w-56 rounded-lg" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-11 w-40 rounded-lg" />
      </div>
    )
  }

  if (hasAuthenticatedUser && scopeError) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
        <span className="grid size-11 place-items-center rounded-full border-2 border-line bg-red text-red-foreground">
          <Lock className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-3 text-balance font-display text-2xl font-extrabold tracking-[-0.02em]">
          Permission check unavailable
        </h1>
        <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
          {scopeError}
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button size="lg" onClick={retryRoleResolution} className="justify-center">
            Retry verification
          </Button>
          <Button
            variant="outline"
            size="lg"
            onClick={async () => {
              await backend.signOut()
              toast('Signed out', 'info')
            }}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Switch account
          </Button>
          <Link
            href="/"
            className={buttonStyles({ variant: 'outline', size: 'lg', className: 'justify-center' })}
          >
            Back to the shop
          </Link>
        </div>
      </div>
    )
  }

  if (copy.allowed(session)) return null

  const next = encodeURIComponent(pathname || '/')

  return (
    <div className="mx-auto max-w-lg rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
      <span className="grid size-11 place-items-center rounded-full border-2 border-line bg-gold text-ink">
        <Lock className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-3 text-balance font-display text-2xl font-extrabold tracking-[-0.02em]">
        {copy.title}
      </h1>
      {session ? (
        <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
          {scope === 'owner' && sellerAuthState.status === 'denied' ? (
            <>
              You are signed in as <strong className="text-foreground">{session.name}</strong>,
              which is not enrolled as an active store seller in{' '}
              <code className="font-mono text-xs">public.seller_users</code> (verified via{' '}
              <code className="font-mono text-xs">is_thrifted_authorized_seller()</code>).
            </>
          ) : (
            <>
              You are signed in as <strong className="text-foreground">{session.name}</strong>,
              which does not have access here. This area needs {copy.roleLabel}.
            </>
          )}
        </p>
      ) : (
        <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
          {copy.body}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link
          href={`/sign-in?next=${next}`}
          className={buttonStyles({ size: 'lg', className: 'justify-center' })}
        >
          Sign in
        </Link>
        {session && (
          <Button
            variant="outline"
            size="lg"
            onClick={async () => {
              await backend.signOut()
              toast('Signed out', 'info')
            }}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Switch account
          </Button>
        )}
        <Link
          href="/"
          className={buttonStyles({ variant: 'outline', size: 'lg', className: 'justify-center' })}
        >
          Back to the shop
        </Link>
      </div>
    </div>
  )
}

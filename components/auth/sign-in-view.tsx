'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CircleAlert, LogIn } from 'lucide-react'

import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/lib/demo/backend'
import type { SessionUser } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button } from '@/components/ui-kit/button'
import { Field, inputClass } from '@/components/ui-kit/field'

function destinationFor(session: SessionUser, next: string | null): string {
  if (next && next.startsWith('/') && !next.startsWith('//')) return next
  if (session.role === 'admin') return '/admin'
  if (session.role === 'owner') return '/owner'
  return '/account'
}

export function SignInView({ next }: { next: string | null }) {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setError(undefined)
    setSubmitting(true)
    try {
      const session = await backend.signIn(email, password)
      toast(`Welcome back, ${session.name.split(' ')[0]}`)
      router.push(destinationFor(session, next))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign you in.')
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Welcome back
        </p>
        <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.025em]">
          Sign in to THRIFTED
        </h1>
        <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
          Track orders, answer offers and keep the conversation with the store in one place.
        </p>

        {state.session && (
          <div className="mt-4 rounded-lg border-2 border-line/20 bg-surface-raised p-3.5 text-sm font-medium">
            You are already signed in as <strong>{state.session.name}</strong>.{' '}
            <Link
              href={destinationFor(state.session, next)}
              className="font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
            >
              Continue
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3 text-sm font-bold text-red-text"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <Field label="Email address" htmlFor="sign-in-email">
            <input
              id="sign-in-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              aria-invalid={Boolean(error)}
              className={inputClass}
            />
          </Field>

          <Field label="Password" htmlFor="sign-in-password">
            <input
              id="sign-in-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              aria-invalid={Boolean(error)}
              className={inputClass}
            />
          </Field>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
            >
              Forgot password?
            </Link>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <LogIn className="size-4" aria-hidden="true" />
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-4 text-sm font-medium text-muted-foreground">
          New to THRIFTED?{' '}
          <Link
            href="/register"
            className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            Create an account
          </Link>
        </p>
      </div>

      <section
        aria-labelledby="demo-accounts-heading"
        className="mt-4 rounded-xl border-2 border-dashed border-line/30 bg-surface p-4 sm:p-5"
      >
        <h2
          id="demo-accounts-heading"
          className="font-display text-lg font-extrabold tracking-[-0.01em]"
        >
          Demo accounts
        </h2>
        <p className="mt-1 text-xs font-semibold leading-relaxed text-muted-foreground">
          Tap an account to fill the form, then sign in. Every demo account uses password{' '}
          <strong className="text-foreground">{DEMO_PASSWORD}</strong>. These are not real accounts —
          production sign-in uses Firebase Authentication.
        </p>
        <ul className="mt-3 space-y-2">
          {DEMO_ACCOUNTS.map((account) => (
            <li
              key={account.email}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-line/20 bg-surface-raised p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold">
                  {account.label}{' '}
                  <span className="font-semibold text-muted-foreground">· {account.session.name}</span>
                </p>
                <p className="truncate text-xs font-semibold text-muted-foreground">
                  {account.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(account.email)
                  setPassword(account.password)
                  setError(undefined)
                }}
                className="rounded-md border-2 border-line bg-surface px-3 py-1.5 text-xs font-extrabold transition-colors hover:bg-gold hover:text-ink"
              >
                Fill {account.label.toLowerCase()} details
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs font-semibold text-muted-foreground">
          Looking for the store?{' '}
          <Link
            href="/shop"
            className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            Back to the shop
          </Link>
        </p>
      </section>
    </div>
  )
}

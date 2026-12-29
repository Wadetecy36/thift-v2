
import { useState, type FormEvent } from 'react'
import Link from '@/v0/shims/link'
import { useRouter } from '@/v0/shims/navigation'
import { CircleAlert, LogIn } from 'lucide-react'

import type { SessionUser } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { formatFirebaseAuthError } from '@/lib/safety'
import { Button } from '@/v0/components/ui-kit/button'
import { Field, inputClass } from '@/v0/components/ui-kit/field'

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
      setError(formatFirebaseAuthError(err, 'Could not sign you in. Please try again.'))
      setSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    if (submitting) return
    setError(undefined)
    setSubmitting(true)
    try {
      const session = await backend.signInWithGoogle()
      toast(`Welcome, ${session.name.split(' ')[0]}`)
      router.push(destinationFor(session, next))
    } catch (err) {
      setError(formatFirebaseAuthError(err, 'Google sign-in failed. Please try again.'))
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

          <div className="relative flex items-center py-1" aria-hidden="true">
            <div className="flex-grow border-t-2 border-line/20" />
            <span className="mx-3 shrink text-sm font-semibold text-muted-foreground">or</span>
            <div className="flex-grow border-t-2 border-line/20" />
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            disabled={submitting}
            onClick={() => void handleGoogleSignIn()}
          >
            Continue with Google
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

      <p className="mt-4 text-center text-xs font-semibold text-muted-foreground">
        Looking for the store?{' '}
        <Link
          href="/shop"
          className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          Back to the shop
        </Link>
      </p>

    </div>
  )
}

'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Send } from 'lucide-react'

import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button } from '@/components/ui-kit/button'
import { Field, inputClass } from '@/components/ui-kit/field'

export function ForgotPasswordView() {
  const { backend } = useMarketplace()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter the email address on your account.')
      return
    }
    setError(undefined)
    setSubmitting(true)
    try {
      const result = await backend.requestPasswordReset(email)
      setSentTo(result.email)
      toast('Password reset requested', 'info')
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) {
    return (
      <div className="w-full max-w-md rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
        <span className="inline-grid size-12 place-items-center rounded-full border-2 border-line bg-gold text-ink">
          <Check className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-balance font-display text-3xl font-extrabold tracking-[-0.025em]">
          Check your inbox
        </h1>
        <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
          If an account exists for <strong className="text-foreground">{sentTo}</strong>, a reset
          link is on its way. It expires in one hour.
        </p>
        <p className="mt-4 rounded-lg border-2 border-line/20 bg-surface-raised p-3 text-xs font-semibold leading-relaxed text-muted-foreground">
          Demo note: no email is sent here. In production the existing Firebase Authentication
          sends the reset link.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/sign-in"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border-2 border-line bg-inverse px-4 text-sm font-extrabold text-inverse-foreground shadow-hard-sm"
          >
            Back to sign in
          </Link>
          <Button variant="outline" onClick={() => setSentTo(null)}>
            Use another email
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full max-w-md rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
        Account help
      </p>
      <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.025em]">
        Reset your password
      </h1>
      <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
        Enter the email address on your account and we will send a link to choose a new password.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <Field label="Email address" htmlFor="reset-email" error={error} errorId="reset-email-error">
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setError(undefined)
            }}
            placeholder="you@example.com"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'reset-email-error' : undefined}
            className={inputClass}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          <Send className="size-4" aria-hidden="true" />
          {submitting ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>

      <Link
        href="/sign-in"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to sign in
      </Link>
    </div>
  )
}

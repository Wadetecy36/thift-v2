
import { useState, type FormEvent } from 'react'
import Link from '@/v0/shims/link'
import { useRouter } from '@/v0/shims/navigation'
import { CircleAlert, UserPlus } from 'lucide-react'

import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { formatFirebaseAuthError } from '@/lib/safety'
import { Button } from '@/v0/components/ui-kit/button'
import { Checkbox, Field, inputClass } from '@/v0/components/ui-kit/field'

type Values = {
  name: string
  email: string
  phone: string
  password: string
  confirm: string
  terms: boolean
}

type Errors = Partial<Record<'name' | 'email' | 'phone' | 'password' | 'confirm' | 'terms', string>>

export function RegisterView() {
  const { backend } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()
  const [values, setValues] = useState<Values>({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
    terms: false,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)

  function setField<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function validate(): Errors {
    const next: Errors = {}
    if (values.name.trim().length < 2) next.name = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      next.email = 'Enter a valid email address.'
    }
    if (!/^[+0-9 ()-]{9,}$/.test(values.phone.trim())) {
      next.phone = 'Enter a phone number with at least 9 digits.'
    }
    if (values.password.length < 8) next.password = 'Use at least 8 characters.'
    if (values.confirm !== values.password) next.confirm = 'The passwords do not match.'
    if (!values.terms) next.terms = 'Please accept the store policies to continue.'
    return next
  }

  async function handleGoogleSignUp() {
    if (submitting) return
    setFormError(undefined)
    setSubmitting(true)
    try {
      const session = await backend.signInWithGoogle()
      toast(`Welcome to THRIFTED, ${session.name.split(' ')[0]}`)
      if (session.role === 'admin') router.push('/admin')
      else if (session.role === 'owner') router.push('/owner')
      else router.push('/account')
    } catch (err) {
      setFormError(formatFirebaseAuthError(err, 'Google sign-in failed. Please try again.'))
      setSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setFormError(undefined)
    setSubmitting(true)
    try {
      const session = await backend.register({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      })
      toast(`Welcome to THRIFTED, ${session.name.split(' ')[0]}`)
      router.push('/account')
    } catch (err) {
      setFormError(formatFirebaseAuthError(err, 'Could not create your account. Please try again.'))
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
        Join THRIFTED
      </p>
      <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.025em]">
        Create your account
      </h1>
      <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
        Save pieces, make offers and keep every order and message in one place.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        {formError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3 text-sm font-bold text-red-text"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {formError}
          </p>
        )}

        <Field label="Full name" htmlFor="register-name" error={errors.name} errorId="register-name-error">
          <input
            id="register-name"
            autoComplete="name"
            value={values.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="e.g. Ama Serwaa"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'register-name-error' : undefined}
            className={inputClass}
          />
        </Field>

        <Field label="Email address" htmlFor="register-email" error={errors.email} errorId="register-email-error">
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => setField('email', event.target.value)}
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
            className={inputClass}
          />
        </Field>

        <Field
          label="Phone number"
          htmlFor="register-phone"
          error={errors.phone}
          errorId="register-phone-error"
          hint="Used for delivery calls when you order."
        >
          <input
            id="register-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => setField('phone', event.target.value)}
            placeholder="+233 24 000 0000"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'register-phone-error' : 'register-phone-hint'}
            className={inputClass}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="register-password" error={errors.password} errorId="register-password-error">
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={(event) => setField('password', event.target.value)}
              placeholder="At least 8 characters"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
              className={inputClass}
            />
          </Field>
          <Field label="Confirm password" htmlFor="register-confirm" error={errors.confirm} errorId="register-confirm-error">
            <input
              id="register-confirm"
              type="password"
              autoComplete="new-password"
              value={values.confirm}
              onChange={(event) => setField('confirm', event.target.value)}
              placeholder="Repeat password"
              aria-invalid={Boolean(errors.confirm)}
              aria-describedby={errors.confirm ? 'register-confirm-error' : undefined}
              className={inputClass}
            />
          </Field>
        </div>

        <div>
          <Checkbox
            id="register-terms"
            checked={values.terms}
            onChange={(terms) => setField('terms', terms)}
            label="I agree to the store policies"
            description="Delivery, returns and cash on delivery as described in the help centre."
          />
          {errors.terms && (
            <p id="register-terms-error" className="mt-1.5 text-sm font-bold text-red-text">
              {errors.terms}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          <UserPlus className="size-4" aria-hidden="true" />
          {submitting ? 'Creating account…' : 'Create account'}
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
          onClick={() => void handleGoogleSignUp()}
        >
          Continue with Google
        </Button>
      </form>

      <p className="mt-4 text-sm font-medium text-muted-foreground">
        Already have an account?{' '}
        <Link
          href="/sign-in"
          className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}

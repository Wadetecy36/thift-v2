'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LogOut, RefreshCw, ShieldCheck } from 'lucide-react'

import { GH_REGIONS } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { ThemeToggle } from '@/components/providers/theme-toggle'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { ConfirmDialog } from '@/components/ui-kit/dialog'
import { Field, SelectShell, inputClass, selectClass } from '@/components/ui-kit/field'

type Values = {
  name: string
  phone: string
  city: string
  region: string
}

type Errors = Partial<Record<'name' | 'phone', string>>

export function SettingsView() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()
  const session = state.session
  const customer =
    session?.role === 'customer'
      ? state.customers.find((entry) => entry.id === session.id)
      : undefined

  const [values, setValues] = useState<Values>({
    name: session?.name ?? '',
    phone: customer?.phone ?? '',
    city: customer?.city ?? 'Accra',
    region: customer?.region ?? 'Greater Accra',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  function setField<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (key in errors) {
      setErrors((current) => ({ ...current, [key]: undefined }))
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: Errors = {}
    if (values.name.trim().length < 2) next.name = 'Enter your full name.'
    if (!/^[+0-9 ()-]{9,}$/.test(values.phone.trim())) next.phone = 'Enter a phone number with at least 9 digits.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await backend.updateProfile(values)
      toast('Profile updated')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update your profile.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Settings
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
          Account settings
        </h1>
        <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
          Your profile, appearance and demo controls. Delivery addresses live under Addresses.
        </p>
      </header>

      <div className="mt-6 space-y-5">
        <section
          aria-labelledby="settings-profile-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-profile-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Profile
          </h2>
          <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="settings-name" error={errors.name} errorId="settings-name-error">
                <input
                  id="settings-name"
                  autoComplete="name"
                  value={values.name}
                  onChange={(event) => setField('name', event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'settings-name-error' : undefined}
                  className={inputClass}
                />
              </Field>
              <Field label="Phone number" htmlFor="settings-phone" error={errors.phone} errorId="settings-phone-error">
                <input
                  id="settings-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={values.phone}
                  onChange={(event) => setField('phone', event.target.value)}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'settings-phone-error' : undefined}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Email address"
                htmlFor="settings-email"
                hint="Sign-in email is managed by Firebase Authentication in production."
              >
                <input
                  id="settings-email"
                  type="email"
                  value={session?.email ?? ''}
                  readOnly
                  disabled
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="City" htmlFor="settings-city">
                  <input
                    id="settings-city"
                    value={values.city}
                    onChange={(event) => setField('city', event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Region" htmlFor="settings-region">
                  <SelectShell>
                    <select
                      id="settings-region"
                      value={values.region}
                      onChange={(event) => setField('region', event.target.value)}
                      className={selectClass}
                    >
                      {GH_REGIONS.map((region) => (
                        <option key={region} value={region}>
                          {region}
                        </option>
                      ))}
                    </select>
                  </SelectShell>
                </Field>
              </div>
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save profile'}
            </Button>
          </form>
        </section>

        <section
          aria-labelledby="settings-appearance-heading"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <div>
            <h2
              id="settings-appearance-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              Appearance
            </h2>
            <p className="mt-1 max-w-md text-sm font-medium leading-relaxed text-muted-foreground">
              Light paper or warm charcoal after sundown. Your choice is saved in a cookie so the
              right theme loads without a flash.
            </p>
          </div>
          <ThemeToggle />
        </section>

        <section
          aria-labelledby="settings-security-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-security-heading"
            className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            <ShieldCheck className="size-5 text-green-text" aria-hidden="true" />
            Password &amp; sign-in
          </h2>
          <p className="mt-2 max-w-prose text-sm font-medium leading-relaxed text-muted-foreground">
            Password resets and sign-in methods are handled by the existing Firebase Authentication
            in production. This demo uses the shared demo password{' '}
            <strong className="text-foreground">demo1234</strong>; nothing here is a real
            credential.
          </p>
          <Link href="/forgot-password" className={buttonStyles({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
            Send password reset instructions
          </Link>
        </section>

        <section
          aria-labelledby="settings-session-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="settings-session-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Session &amp; demo data
          </h2>
          <p className="mt-2 max-w-prose text-sm font-medium leading-relaxed text-muted-foreground">
            Everything in this demo — orders, offers, messages, saved pieces and profile edits —
            is stored in this browser. Resetting puts the sample data back the way it started.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                await backend.signOut()
                toast('Signed out')
                router.push('/')
              }}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
            <Button variant="outline" onClick={() => setResetOpen(true)}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Reset demo data
            </Button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset the demo data?"
        description="Orders you placed, offers, messages, addresses and profile edits in this browser will be replaced with the starting sample data. You will be signed out."
        confirmLabel="Reset demo data"
        onConfirm={async () => {
          backend.resetDemo()
          toast('Demo data reset to the starting point', 'info')
          router.push('/')
        }}
      />
    </div>
  )
}

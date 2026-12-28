'use client'

import { useState, type FormEvent } from 'react'
import { MapPin, Plus } from 'lucide-react'

import { GH_REGIONS } from '@/lib/format'
import type { Address } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Pill } from '@/components/ui-kit/badge'
import { Button } from '@/components/ui-kit/button'
import { ConfirmDialog, Modal } from '@/components/ui-kit/dialog'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Checkbox, Field, SelectShell, inputClass, selectClass } from '@/components/ui-kit/field'

type FormValues = {
  label: string
  recipient: string
  phone: string
  line1: string
  landmark: string
  city: string
  region: string
  isDefault: boolean
}

type FormErrors = Partial<Record<'recipient' | 'phone' | 'line1' | 'city', string>>

const EMPTY_FORM: FormValues = {
  label: 'Home',
  recipient: '',
  phone: '',
  line1: '',
  landmark: '',
  city: '',
  region: 'Greater Accra',
  isDefault: false,
}

export function AddressesView() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const customer =
    session?.role === 'customer'
      ? state.customers.find((entry) => entry.id === session.id)
      : undefined

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [values, setValues] = useState<FormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null)

  const addresses = [...state.addresses].sort((a, b) =>
    a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1,
  )

  function setField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (key in errors) {
      setErrors((current) => {
        const next = { ...current }
        delete next[key as keyof FormErrors]
        return next
      })
    }
  }

  function openAdd() {
    setEditingId(null)
    setErrors({})
    setValues({
      ...EMPTY_FORM,
      recipient: session?.name ?? '',
      phone: customer?.phone ?? '',
      isDefault: state.addresses.length === 0,
    })
    setModalOpen(true)
  }

  function openEdit(address: Address) {
    setEditingId(address.id)
    setErrors({})
    setValues({
      label: address.label,
      recipient: address.recipient,
      phone: address.phone,
      line1: address.line1,
      landmark: address.landmark ?? '',
      city: address.city,
      region: address.region,
      isDefault: address.isDefault,
    })
    setModalOpen(true)
  }

  function validate(): FormErrors {
    const next: FormErrors = {}
    if (values.recipient.trim().length < 2) next.recipient = 'Enter who receives deliveries here.'
    if (!/^[+0-9 ()-]{9,}$/.test(values.phone.trim())) next.phone = 'Enter a phone number the rider can call.'
    if (values.line1.trim().length < 4) next.line1 = 'Enter the street address or house number.'
    if (values.city.trim().length < 2) next.city = 'Enter the town or city.'
    return next
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    const payload = {
      label: values.label.trim() || 'Home',
      recipient: values.recipient,
      phone: values.phone,
      line1: values.line1,
      landmark: values.landmark || undefined,
      city: values.city,
      region: values.region,
      isDefault: values.isDefault,
    }
    try {
      if (editingId) {
        await backend.updateAddress(editingId, payload)
        toast('Address updated')
      } else {
        await backend.addAddress(payload)
        toast('Address added')
      }
      setModalOpen(false)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save the address.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Delivery details
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            Addresses
          </h1>
          <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
            Save the places you get deliveries. Your default address is filled in for you at
            checkout.
          </p>
        </div>
        <Button size="md" onClick={openAdd}>
          <Plus className="size-4" aria-hidden="true" />
          Add address
        </Button>
      </header>

      {addresses.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No saved addresses yet"
          description="Add a home, work or family address and checkout will fill it in for you next time."
          className="mt-6"
          action={
            <Button onClick={openAdd}>
              <Plus className="size-4" aria-hidden="true" />
              Add your first address
            </Button>
          }
        />
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <li
              key={address.id}
              className="flex flex-col rounded-xl border-2 border-line/20 bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold tracking-[-0.01em]">
                  {address.label}
                </h2>
                {address.isDefault && (
                  <Pill className="border-line bg-gold text-ink">Default</Pill>
                )}
              </div>
              <p className="mt-2 text-sm font-extrabold">{address.recipient}</p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                {address.line1}
                {address.landmark ? `, ${address.landmark}` : ''}
                <br />
                {address.city}, {address.region}
                <br />
                {address.phone}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-line/10 pt-3">
                {!address.isDefault && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await backend.setDefaultAddress(address.id)
                      toast(`${address.label} is now your default address`)
                    }}
                  >
                    Set as default
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => openEdit(address)}>
                  Edit
                </Button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(address)}
                  className="ml-auto rounded-md px-2 py-1 text-xs font-extrabold text-muted-foreground underline decoration-2 underline-offset-4 transition-colors hover:text-red-text hover:decoration-red-text"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs font-semibold text-muted-foreground">
        Demo addresses live in this browser. In production they are stored against the signed-in
        customer in Supabase.
      </p>

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingId ? 'Edit address' : 'Add an address'}
        description="Used for delivery orders. Pick-up orders do not need an address."
        size="md"
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Label" htmlFor="address-label" hint="e.g. Home, Work, Mum’s place.">
              <input
                id="address-label"
                value={values.label}
                onChange={(event) => setField('label', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Recipient"
              htmlFor="address-recipient"
              error={errors.recipient}
              errorId="address-recipient-error"
            >
              <input
                id="address-recipient"
                value={values.recipient}
                onChange={(event) => setField('recipient', event.target.value)}
                aria-invalid={Boolean(errors.recipient)}
                aria-describedby={errors.recipient ? 'address-recipient-error' : undefined}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Phone number" htmlFor="address-phone" error={errors.phone} errorId="address-phone-error">
            <input
              id="address-phone"
              type="tel"
              inputMode="tel"
              value={values.phone}
              onChange={(event) => setField('phone', event.target.value)}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'address-phone-error' : undefined}
              className={inputClass}
            />
          </Field>

          <Field
            label="Street address or house number"
            htmlFor="address-line1"
            error={errors.line1}
            errorId="address-line1-error"
          >
            <input
              id="address-line1"
              value={values.line1}
              onChange={(event) => setField('line1', event.target.value)}
              placeholder="e.g. House 14, Palm Grove Avenue, East Legon"
              aria-invalid={Boolean(errors.line1)}
              aria-describedby={errors.line1 ? 'address-line1-error' : undefined}
              className={inputClass}
            />
          </Field>

          <Field label="Landmark" htmlFor="address-landmark" optional>
            <input
              id="address-landmark"
              value={values.landmark}
              onChange={(event) => setField('landmark', event.target.value)}
              placeholder="e.g. Behind Melcom"
              className={inputClass}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Town or city" htmlFor="address-city" error={errors.city} errorId="address-city-error">
              <input
                id="address-city"
                value={values.city}
                onChange={(event) => setField('city', event.target.value)}
                aria-invalid={Boolean(errors.city)}
                aria-describedby={errors.city ? 'address-city-error' : undefined}
                className={inputClass}
              />
            </Field>
            <Field label="Region" htmlFor="address-region">
              <SelectShell>
                <select
                  id="address-region"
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

          <Checkbox
            id="address-default"
            label="Use as my default address"
            checked={values.isDefault}
            onChange={(isDefault) => setField('isDefault', isDefault)}
          />

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add address'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete this address?"
        description={
          deleteTarget
            ? `${deleteTarget.label} — ${deleteTarget.line1}, ${deleteTarget.city} will be removed from your saved addresses.`
            : ''
        }
        confirmLabel="Delete address"
        onConfirm={async () => {
          if (!deleteTarget) return
          await backend.removeAddress(deleteTarget.id)
          toast('Address deleted', 'info')
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}

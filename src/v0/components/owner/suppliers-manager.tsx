import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pencil, Plus, Search, Truck, UserCheck, UserX } from 'lucide-react'

import {
  createSupplier,
  fetchSuppliers,
  updateSupplier,
  type SettlementModel,
  type SupplierRecord,
} from '@/lib/supabase/retail'
import { useToast } from '@/v0/components/providers/toast-provider'
import { PageHeading } from '@/v0/components/dashboard/page-heading'
import { StatCard } from '@/v0/components/dashboard/stat-card'
import { Pill } from '@/v0/components/ui-kit/badge'
import { Button } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, SelectShell, inputClass, selectClass, textareaClass } from '@/v0/components/ui-kit/field'
import { cn } from '@/v0/lib/utils'

type FormState = {
  name: string
  contactPerson: string
  phone: string
  email: string
  defaultSettlementModel: SettlementModel
  notes: string
  isActive: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  defaultSettlementModel: 'unassigned',
  notes: '',
  isActive: true,
}

const SETTLEMENT_LABELS: Record<SettlementModel, string> = {
  unassigned: 'Decide per batch',
  consignment: 'Consignment',
  wholesale: 'Wholesale',
}

export function SuppliersManager() {
  const { toast } = useToast()
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SupplierRecord | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const loadSuppliers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setSuppliers(await fetchSuppliers())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load suppliers.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSuppliers()
  }, [loadSuppliers])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return suppliers.filter((supplier) => {
      if (!showInactive && !supplier.isActive) return false
      if (!q) return true
      return [supplier.name, supplier.contactPerson, supplier.phone, supplier.email]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [suppliers, query, showInactive])

  const activeCount = suppliers.filter((s) => s.isActive).length
  const consignmentCount = suppliers.filter((s) => s.defaultSettlementModel === 'consignment').length
  const wholesaleCount = suppliers.filter((s) => s.defaultSettlementModel === 'wholesale').length

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  function openEdit(supplier: SupplierRecord) {
    setEditing(supplier)
    setForm({
      name: supplier.name,
      contactPerson: supplier.contactPerson ?? '',
      phone: supplier.phone ?? '',
      email: supplier.email ?? '',
      defaultSettlementModel: supplier.defaultSettlementModel,
      notes: supplier.notes ?? '',
      isActive: supplier.isActive,
    })
    setFormOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      if (editing) {
        await updateSupplier(editing.id, form)
        toast(`Updated supplier ${form.name.trim()}`)
      } else {
        await createSupplier(form)
        toast(`Added supplier ${form.name.trim()}`)
      }
      setFormOpen(false)
      setEditing(null)
      setForm(EMPTY_FORM)
      await loadSuppliers()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save supplier.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(supplier: SupplierRecord) {
    try {
      await updateSupplier(supplier.id, {
        name: supplier.name,
        contactPerson: supplier.contactPerson ?? undefined,
        phone: supplier.phone ?? undefined,
        email: supplier.email ?? undefined,
        notes: supplier.notes ?? undefined,
        defaultSettlementModel: supplier.defaultSettlementModel,
        isActive: !supplier.isActive,
      })
      toast(supplier.isActive ? `Marked ${supplier.name} inactive` : `Reactivated ${supplier.name}`)
      await loadSuppliers()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update supplier status.', 'error')
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Retail operations"
        title="Suppliers"
        description="Private records of external clothing vendors supplying THRIFTED. Suppliers never have dashboard access and never appear on the public storefront."
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" aria-hidden="true" />
            Add supplier
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active suppliers" value={activeCount} icon={Truck} />
        <StatCard label="Total records" value={suppliers.length} icon={UserCheck} />
        <StatCard label="Consignment default" value={consignmentCount} icon={Truck} />
        <StatCard label="Wholesale default" value={wholesaleCount} icon={Truck} />
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-xl border-2 border-line bg-surface p-4 sm:p-5"
        >
          <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
            {editing ? `Edit ${editing.name}` : 'New supplier'}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Supplier name" htmlFor="supplier-name">
              <input
                id="supplier-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Kantamanto Bale Hub"
                className={inputClass}
                required
              />
            </Field>
            <Field label="Contact person" htmlFor="supplier-contact" optional>
              <input
                id="supplier-contact"
                value={form.contactPerson}
                onChange={(e) => setForm((prev) => ({ ...prev, contactPerson: e.target.value }))}
                placeholder="e.g. Kwame Mensah"
                className={inputClass}
              />
            </Field>
            <Field label="Phone" htmlFor="supplier-phone" optional>
              <input
                id="supplier-phone"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+233 24 000 0000"
                className={inputClass}
              />
            </Field>
            <Field
              label="Email"
              htmlFor="supplier-email"
              optional
              hint="Contact record only — never grants login."
            >
              <input
                id="supplier-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="supplier@example.com"
                className={inputClass}
              />
            </Field>
            <Field label="Default settlement model" htmlFor="supplier-model">
              <SelectShell>
                <select
                  id="supplier-model"
                  value={form.defaultSettlementModel}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      defaultSettlementModel: e.target.value as SettlementModel,
                    }))
                  }
                  className={selectClass}
                >
                  <option value="unassigned">Decide per batch</option>
                  <option value="consignment">Consignment</option>
                  <option value="wholesale">Wholesale</option>
                </select>
              </SelectShell>
            </Field>
            <Field label="Notes" htmlFor="supplier-notes" optional className="sm:col-span-2">
              <textarea
                id="supplier-notes"
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Sourcing focus, agreed turnaround, pickup location…"
                className={textareaClass}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save supplier' : 'Create supplier'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="supplier-search" className="sr-only">
            Search suppliers
          </label>
          <input
            id="supplier-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, contact or phone…"
            className={`${inputClass} pl-9`}
          />
        </div>
        <Button
          type="button"
          variant={showInactive ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setShowInactive((prev) => !prev)}
        >
          {showInactive ? 'Showing inactive' : 'Show inactive'}
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3.5 text-sm font-bold text-red-text"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm font-semibold text-muted-foreground">Loading suppliers…</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={suppliers.length === 0 ? 'No suppliers recorded yet' : 'No matching suppliers'}
          description={
            suppliers.length === 0
              ? 'Add your first external vendor so intake batches, product sourcing and settlements can be tracked privately.'
              : 'Try a different search term or toggle inactive records.'
          }
          className="mt-5"
          action={
            suppliers.length === 0 ? (
              <Button onClick={openCreate}>
                <Plus className="size-4" aria-hidden="true" />
                Add supplier
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border-2 border-line/20 bg-surface">
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
            <caption className="sr-only">Private supplier directory</caption>
            <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-extrabold">Supplier</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Contact</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Default model</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Status</th>
                <th scope="col" className="px-4 py-3 text-right font-extrabold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-line/10">
              {filtered.map((supplier) => (
                <tr key={supplier.id}>
                  <td className="px-4 py-3">
                    <p className="font-bold">{supplier.name}</p>
                    {supplier.notes && (
                      <p className="max-w-xs truncate text-xs font-medium text-muted-foreground">
                        {supplier.notes}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{supplier.contactPerson || '—'}</p>
                    <p className="text-xs font-medium text-muted-foreground">
                      {[supplier.phone, supplier.email].filter(Boolean).join(' · ') || 'No contact info'}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <Pill className="border-line/30 bg-surface-raised">
                      {SETTLEMENT_LABELS[supplier.defaultSettlementModel]}
                    </Pill>
                  </td>
                  <td className="px-3 py-3">
                    <Pill
                      className={cn(
                        'uppercase tracking-[0.06em]',
                        supplier.isActive
                          ? 'border-line bg-green text-green-foreground'
                          : 'border-line/25 bg-muted text-muted-foreground',
                      )}
                    >
                      {supplier.isActive ? 'Active' : 'Inactive'}
                    </Pill>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => openEdit(supplier)}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => void toggleActive(supplier)}>
                        {supplier.isActive ? (
                          <UserX className="size-3.5" aria-hidden="true" />
                        ) : (
                          <UserCheck className="size-3.5" aria-hidden="true" />
                        )}
                        {supplier.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, CheckCircle2, Clock, Plus, Rocket, Trash2 } from 'lucide-react'

import {
  createClothingDrop,
  deleteClothingDrop,
  fetchClothingDrops,
  getNextIntendedDropDate,
  publishClothingDrop,
  updateClothingDrop,
  type ClothingDropRecord,
  type DropStatus,
  type DropWeekday,
} from '@/lib/supabase/retail'
import { formatDateTime, formatPrice } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { PageHeading } from '@/v0/components/dashboard/page-heading'
import { StatCard } from '@/v0/components/dashboard/stat-card'
import { Pill } from '@/v0/components/ui-kit/badge'
import { Button } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Checkbox, Field, SelectShell, inputClass, selectClass, textareaClass } from '@/v0/components/ui-kit/field'
import { cn } from '@/v0/lib/utils'

const STATUS_LABELS: Record<DropStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
}

const STATUS_STYLES: Record<DropStatus, string> = {
  draft: 'border-line bg-gold text-ink',
  scheduled: 'border-line bg-surface-raised text-foreground',
  published: 'border-line bg-green text-green-foreground',
  archived: 'border-line/25 bg-muted text-muted-foreground',
}

function toDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function DropsManager() {
  const { ownerData } = useMarketplace()
  const { toast } = useToast()
  const products = ownerData.products

  const [drops, setDrops] = useState<ClothingDropRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ClothingDropRecord | null>(null)
  const [saving, setSaving] = useState(false)
  const [publishListingsFlag, setPublishListingsFlag] = useState(true)

  const suggested = getNextIntendedDropDate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [scheduledFor, setScheduledFor] = useState(() => toDatetimeLocal(suggested.date))
  const [intendedWeekday, setIntendedWeekday] = useState<DropWeekday>(suggested.weekday)
  const [status, setStatus] = useState<Extract<DropStatus, 'draft' | 'scheduled' | 'archived'>>('draft')
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const loadDrops = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setDrops(await fetchClothingDrops())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load clothing drops.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDrops()
  }, [loadDrops])

  function openCreate() {
    const next = getNextIntendedDropDate()
    setEditing(null)
    setTitle('')
    setDescription('')
    setScheduledFor(toDatetimeLocal(next.date))
    setIntendedWeekday(next.weekday)
    setStatus('draft')
    setSelectedIds([])
    setFormOpen(true)
  }

  function openEdit(drop: ClothingDropRecord) {
    setEditing(drop)
    setTitle(drop.title)
    setDescription(drop.description ?? '')
    setScheduledFor(toDatetimeLocal(new Date(drop.scheduledFor)))
    setIntendedWeekday(drop.intendedWeekday ?? 'monday')
    setStatus(drop.status === 'published' ? 'scheduled' : drop.status)
    setSelectedIds(drop.productIds)
    setFormOpen(true)
  }

  function toggleProduct(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        title,
        description,
        scheduledFor: new Date(scheduledFor).toISOString(),
        intendedWeekday,
        status,
        productIds: selectedIds,
      }
      if (editing) {
        await updateClothingDrop(editing.id, payload)
        toast(`Updated drop "${title.trim()}"`)
      } else {
        await createClothingDrop(payload)
        toast(`Created drop "${title.trim()}"`)
      }
      setFormOpen(false)
      setEditing(null)
      await loadDrops()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save clothing drop.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish(drop: ClothingDropRecord) {
    try {
      await publishClothingDrop(drop.id, publishListingsFlag)
      toast(`Published drop "${drop.title}"`)
      await loadDrops()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not publish drop.', 'error')
    }
  }

  async function handleDelete(drop: ClothingDropRecord) {
    try {
      await deleteClothingDrop(drop.id)
      toast(`Deleted drop "${drop.title}"`, 'info')
      await loadDrops()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete drop.', 'error')
    }
  }

  const publishedCount = drops.filter((d) => d.status === 'published').length
  const scheduledCount = drops.filter((d) => d.status === 'scheduled').length

  return (
    <div>
      <PageHeading
        eyebrow="Retail operations"
        title="Clothing drops"
        description="Curate and schedule clothing releases around THRIFTED's intended Monday, Wednesday and Saturday cadence. Drops stay private until explicitly published."
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" aria-hidden="true" />
            Plan drop
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Scheduled drops" value={scheduledCount} icon={Clock} tone={scheduledCount > 0 ? 'gold' : 'default'} />
        <StatCard label="Published drops" value={publishedCount} icon={CheckCircle2} tone="green" />
        <StatCard label="Cadence" value="Mon · Wed · Sat" icon={CalendarDays} />
      </div>

      <p className="mt-4 rounded-lg border-2 border-dashed border-line/30 bg-surface-raised p-3 text-xs font-semibold text-muted-foreground">
        Explicit publication control: drops are never silently auto-published by the browser. Use
        &nbsp;<strong className="text-foreground">Publish drop</strong> when a release is ready (automated
        timed publishing requires a backend scheduler decision).
      </p>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-xl border-2 border-line bg-surface p-4 sm:p-5"
        >
          <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
            {editing ? `Edit ${editing.title}` : 'Plan a clothing drop'}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Drop title" htmlFor="drop-title" className="sm:col-span-2">
              <input
                id="drop-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Saturday Denim & Streetwear Edit"
                className={inputClass}
                required
              />
            </Field>
            <Field label="Scheduled publish date & time" htmlFor="drop-date">
              <input
                id="drop-date"
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Intended drop day" htmlFor="drop-weekday">
              <SelectShell>
                <select
                  id="drop-weekday"
                  value={intendedWeekday}
                  onChange={(e) => setIntendedWeekday(e.target.value as DropWeekday)}
                  className={selectClass}
                >
                  <option value="monday">Monday</option>
                  <option value="wednesday">Wednesday</option>
                  <option value="saturday">Saturday</option>
                </select>
              </SelectShell>
            </Field>
            <Field label="Status" htmlFor="drop-status">
              <SelectShell>
                <select
                  id="drop-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as Extract<DropStatus, 'draft' | 'scheduled' | 'archived'>)
                  }
                  className={selectClass}
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="archived">Archived</option>
                </select>
              </SelectShell>
            </Field>
            <Field label="Description" htmlFor="drop-desc" optional className="sm:col-span-2">
              <textarea
                id="drop-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short story or highlights for this release…"
                className={textareaClass}
              />
            </Field>
          </div>

          <div className="mt-4">
            <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
              Assign inventory pieces ({selectedIds.length} selected)
            </p>
            {products.length === 0 ? (
              <p className="mt-2 text-xs font-medium text-muted-foreground">
                No inventory items loaded yet.
              </p>
            ) : (
              <ul className="mt-2 grid max-h-60 gap-2 overflow-y-auto rounded-lg border-2 border-line/15 bg-surface-raised p-3 sm:grid-cols-2">
                {products.map((product) => (
                  <li key={product.id}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(product.id)}
                        onChange={() => toggleProduct(product.id)}
                        className="size-4 accent-ink"
                      />
                      <span className="min-w-0 flex-1 truncate">{product.name}</span>
                      <span className="shrink-0 text-xs font-bold text-muted-foreground">
                        {formatPrice(product.price)} · {product.stock}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save drop' : 'Create drop'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="mt-4">
        <Checkbox
          id="drop-publish-listings"
          label="Also publish assigned draft pieces when publishing a drop"
          description="Only draft listings with stock above zero will be published alongside the drop."
          checked={publishListingsFlag}
          onChange={setPublishListingsFlag}
        />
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
        <p className="mt-6 text-sm font-semibold text-muted-foreground">Loading drops…</p>
      ) : drops.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No clothing drops planned yet"
          description="Organise upcoming Monday, Wednesday and Saturday releases and assign pieces before publishing them to the shop."
          className="mt-5"
        />
      ) : (
        <ul className="mt-5 space-y-3">
          {drops.map((drop) => (
            <li key={drop.id} className="rounded-xl border-2 border-line/20 bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-lg font-extrabold">{drop.title}</p>
                    <Pill className={cn('uppercase tracking-[0.06em]', STATUS_STYLES[drop.status])}>
                      {STATUS_LABELS[drop.status]}
                    </Pill>
                    {drop.intendedWeekday && (
                      <Pill className="border-line/30 bg-surface-raised capitalize">
                        {drop.intendedWeekday}
                      </Pill>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">
                    Scheduled {formatDateTime(drop.scheduledFor)} · {drop.productIds.length} piece
                    {drop.productIds.length === 1 ? '' : 's'}
                    {drop.publishedAt ? ` · Published ${formatDateTime(drop.publishedAt)}` : ''}
                  </p>
                  {drop.description && (
                    <p className="mt-1.5 text-sm font-medium text-muted-foreground">
                      {drop.description}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(drop.status === 'draft' || drop.status === 'scheduled') && (
                    <Button size="sm" onClick={() => void handlePublish(drop)}>
                      <Rocket className="size-3.5" aria-hidden="true" />
                      Publish drop
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => openEdit(drop)}>
                    Edit
                  </Button>
                  {(drop.status === 'draft' || drop.status === 'archived') && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDelete(drop)}
                      className="text-red-text"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

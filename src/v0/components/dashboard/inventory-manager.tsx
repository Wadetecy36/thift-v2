
import { useMemo, useState } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import {
  Archive,
  ArchiveRestore,
  Eye,
  EyeOff,
  PackageSearch,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  formatPrice,
  formatSize,
  matchesProductQuery,
} from '@/v0/lib/format'
import type { Category, Product } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { Pill } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { ConfirmDialog } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { SelectShell, inputClass, selectClass } from '@/v0/components/ui-kit/field'
import { PageHeading } from './page-heading'

type Scope = 'owner' | 'admin'
type StatusKey = 'all' | 'published' | 'draft' | 'sold-out' | 'archived'

const STATUS_OPTIONS: { value: StatusKey; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'sold-out', label: 'Sold out' },
  { value: 'archived', label: 'Archived' },
]

function statusOf(product: Product): Exclude<StatusKey, 'all'> {
  if (product.archived) return 'archived'
  if (!product.published) return 'draft'
  if (product.stock < 1) return 'sold-out'
  return 'published'
}

const STATUS_LABEL: Record<Exclude<StatusKey, 'all'>, string> = {
  published: 'Published',
  draft: 'Draft',
  'sold-out': 'Sold out',
  archived: 'Archived',
}

const STATUS_PILL: Record<Exclude<StatusKey, 'all'>, string> = {
  published: 'border-line bg-green text-green-foreground',
  draft: 'border-line bg-gold text-ink',
  'sold-out': 'border-line bg-inverse text-inverse-foreground',
  archived: 'border-line/25 bg-muted text-muted-foreground',
}

const iconButton =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-md border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink disabled:pointer-events-none disabled:opacity-40'

export function InventoryManager({ scope }: { scope: Scope }) {
  const { adminData, ownerData, backend } = useMarketplace()
  const { toast } = useToast()
  const basePath = scope === 'admin' ? '/admin/products' : '/owner/inventory'
  const scopedProducts = scope === 'admin' ? adminData.products : ownerData.products

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [status, setStatus] = useState<StatusKey>('all')
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)

  const filtered = useMemo(() => {
    return scopedProducts.filter((product) => {
      if (category !== 'all' && product.category !== category) return false
      if (status !== 'all' && statusOf(product) !== status) return false
      if (query.trim() && !matchesProductQuery(product, query)) return false
      return true
    })
  }, [scopedProducts, category, status, query])

  const counts = useMemo(() => {
    const result: Record<StatusKey, number> = {
      all: scopedProducts.length,
      published: 0,
      draft: 0,
      'sold-out': 0,
      archived: 0,
    }
    for (const product of scopedProducts) result[statusOf(product)] += 1
    return result
  }, [scopedProducts])

  const hasFilters = query.trim() !== '' || category !== 'all' || status !== 'all'

  function clearFilters() {
    setQuery('')
    setCategory('all')
    setStatus('all')
  }

  async function togglePublished(product: Product) {
    try {
      await backend.setProductPublished(product.id, !product.published, scope)
      toast(
        product.published
          ? `Unpublished ${product.name} — hidden from the shop`
          : `Published ${product.name} — it is live in the shop now`,
      )
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update this listing.', 'error')
    }
  }

  async function toggleArchived(product: Product) {
    try {
      await backend.archiveProduct(product.id, !product.archived, scope)
      toast(
        product.archived
          ? `Restored ${product.name} as a draft — publish it when it is ready`
          : `Archived ${product.name} — removed from the shop`,
        'info',
      )
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update this listing.', 'error')
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow={scope === 'admin' ? 'Product management' : 'Inventory'}
        title={scope === 'admin' ? 'Product directory' : 'Inventory'}
        description={
          scope === 'admin'
            ? 'Create, edit, publish, archive or delete every THRIFTED listing. Changes are saved to the live catalogue.'
            : 'Add pieces, set prices and stock, publish or archive listings. A single-owner store means this is the only inventory desk.'
        }
        actions={
          <Link href={`${basePath}/new`} className={buttonStyles({ size: 'md' })}>
            <Plus className="size-4" aria-hidden="true" />
            {scope === 'admin' ? 'Create product' : 'Add a piece'}
          </Link>
        }
      />

      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="inventory-search" className="sr-only">
            Search listings
          </label>
          <input
            id="inventory-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, brand, tag or size…"
            className={`${inputClass} pl-9`}
          />
        </div>
        <SelectShell>
          <label htmlFor="inventory-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="inventory-category"
            value={category}
            onChange={(event) => setCategory(event.target.value as Category | 'all')}
            className={selectClass}
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {CATEGORY_LABELS[item]}
              </option>
            ))}
          </select>
        </SelectShell>
        <SelectShell>
          <label htmlFor="inventory-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="inventory-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusKey)}
            className={selectClass}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({counts[option.value]})
              </option>
            ))}
          </select>
        </SelectShell>
      </div>

      <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
        Showing {filtered.length} of {scopedProducts.length} listings
        {hasFilters ? ' (filtered)' : ''}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={scopedProducts.length === 0 ? 'No listings yet' : 'No listings match those filters'}
          description={
            scopedProducts.length === 0
              ? 'Create your first product and it will appear in the shop the moment you publish it.'
              : 'Try a different status, category or search term.'
          }
          className="mt-4"
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Link href={`${basePath}/new`} className={buttonStyles()}>
                <Plus className="size-4" aria-hidden="true" />
                Add a piece
              </Link>
            )
          }
        />
      ) : (
        <>
          <div className="mt-4 hidden overflow-x-auto rounded-xl border-2 border-line/20 bg-surface md:block">
            <table className="w-full min-w-[54rem] border-collapse text-left text-sm">
              <caption className="sr-only">Product listings</caption>
              <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-extrabold">Piece</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Category</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Price</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Stock</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-extrabold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-line/10">
                {filtered.map((product) => {
                  const key = statusOf(product)
                  return (
                    <tr key={product.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="relative block h-14 w-11 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                            <Image src={product.image} alt="" fill sizes="44px" className="object-cover" />
                          </span>
                          <div className="min-w-0">
                            <Link
                              href={`${basePath}/${product.id}`}
                              className="block max-w-60 truncate font-bold hover:underline"
                            >
                              {product.name}
                            </Link>
                            <span className="block text-xs font-semibold text-muted-foreground">
                              {product.brand} · {formatSize(product.size)} · {product.condition}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-semibold">{CATEGORY_LABELS[product.category]}</td>
                      <td className="px-3 py-3 font-extrabold tabular-nums">
                        {formatPrice(product.price)}
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums">{product.stock}</td>
                      <td className="px-3 py-3">
                        <Pill className={cn('uppercase tracking-[0.06em]', STATUS_PILL[key])}>
                          {STATUS_LABEL[key]}
                        </Pill>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`${basePath}/${product.id}`}
                            aria-label={`Edit ${product.name}`}
                            title="Edit listing"
                            className={iconButton}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Link>
                          {!product.archived && (
                            <button
                              type="button"
                              onClick={() => togglePublished(product)}
                              aria-label={
                                product.published
                                  ? `Unpublish ${product.name}`
                                  : `Publish ${product.name}`
                              }
                              title={product.published ? 'Unpublish' : 'Publish'}
                              className={iconButton}
                            >
                              {product.published ? (
                                <EyeOff className="size-4" aria-hidden="true" />
                              ) : (
                                <Eye className="size-4" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleArchived(product)}
                            aria-label={
                              product.archived ? `Restore ${product.name}` : `Archive ${product.name}`
                            }
                            title={product.archived ? 'Restore from archive' : 'Archive'}
                            className={iconButton}
                          >
                            {product.archived ? (
                              <ArchiveRestore className="size-4" aria-hidden="true" />
                            ) : (
                              <Archive className="size-4" aria-hidden="true" />
                            )}
                          </button>
                          {scope === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              aria-label={`Delete ${product.name}`}
                              title="Delete permanently"
                              className={cn(iconButton, 'hover:bg-red-500/10 hover:text-red-text')}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="mt-4 space-y-3 md:hidden">
            {filtered.map((product) => {
              const key = statusOf(product)
              return (
                <li
                  key={product.id}
                  className="rounded-xl border-2 border-line/20 bg-surface p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <span className="relative block h-20 w-16 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                      <Image src={product.image} alt="" fill sizes="64px" className="object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`${basePath}/${product.id}`}
                          className="font-display text-[17px] font-bold leading-snug hover:underline"
                        >
                          {product.name}
                        </Link>
                        <Pill className={cn('shrink-0 uppercase tracking-[0.06em]', STATUS_PILL[key])}>
                          {STATUS_LABEL[key]}
                        </Pill>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                        {product.brand} · {CATEGORY_LABELS[product.category]} · {formatSize(product.size)}
                      </p>
                      <p className="mt-1 text-sm font-extrabold tabular-nums">
                        {formatPrice(product.price)}{' '}
                        <span className="font-semibold text-muted-foreground">
                          · {product.stock} in stock
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-line/10 pt-3">
                    <Link
                      href={`${basePath}/${product.id}`}
                      className={buttonStyles({ variant: 'outline', size: 'sm' })}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Edit
                    </Link>
                    {!product.archived && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => togglePublished(product)}
                      >
                        {product.published ? (
                          <EyeOff className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="size-3.5" aria-hidden="true" />
                        )}
                        {product.published ? 'Unpublish' : 'Publish'}
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => toggleArchived(product)}>
                      {product.archived ? (
                        <ArchiveRestore className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Archive className="size-3.5" aria-hidden="true" />
                      )}
                      {product.archived ? 'Restore' : 'Archive'}
                    </Button>
                    {scope === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        aria-label={`Delete ${product.name}`}
                        className="ml-auto inline-flex size-9 items-center justify-center rounded-md border-2 border-line bg-surface text-foreground transition-colors hover:bg-red-500/10 hover:text-red-text"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <p className="mt-5 text-xs font-semibold text-muted-foreground">
        Inventory changes are saved to Supabase and appear in the shopfront according to each
        listing's published status.
      </p>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete this listing permanently?"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be removed from the catalogue, cart and saved lists. This cannot be undone. Archive or pause instead if you may sell a similar piece later.`
            : ''
        }
        confirmLabel="Delete listing"
        onConfirm={async () => {
          if (!deleteTarget) return
          const name = deleteTarget.name
          try {
            await backend.deleteProduct(deleteTarget.id, scope)
            toast(`Deleted ${name}`)
          } catch (error) {
            toast(error instanceof Error ? error.message : 'Could not delete the listing.', 'error')
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}

'use client'

import { useState, type ChangeEvent, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, ImagePlus, PackageSearch, Trash2 } from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  PRODUCT_IMAGE_LIBRARY,
  SIZE_OPTIONS,
  slugify,
} from '@/lib/format'
import type { Category, Condition, Product, ProductInput } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { ConfirmDialog } from '@/components/ui-kit/dialog'
import { EmptyState } from '@/components/ui-kit/empty-state'
import {
  Checkbox,
  Field,
  SelectShell,
  inputClass,
  selectClass,
  textareaClass,
} from '@/components/ui-kit/field'
import { Skeleton } from '@/components/ui-kit/skeleton'
import { PageHeading } from './page-heading'

type Scope = 'owner' | 'admin'

const LOCATIONS = [
  'Accra',
  'Kumasi',
  'Tema',
  'Takoradi',
  'Koforidua',
  'Cape Coast',
  'Elsewhere in Ghana',
]

type FormState = {
  name: string
  brand: string
  category: Category
  condition: Condition
  size: string
  price: string
  originalPrice: string
  stock: string
  location: string
  collection: '' | 'denim'
  description: string
  tags: string
  image: string
  published: boolean
}

const NEW_FORM: FormState = {
  name: '',
  brand: '',
  category: 'women',
  condition: 'Great',
  size: 'M',
  price: '',
  originalPrice: '',
  stock: '1',
  location: 'Accra',
  collection: '',
  description: '',
  tags: '',
  image: PRODUCT_IMAGE_LIBRARY[0],
  published: false,
}

export function ProductForm({ scope, productId }: { scope: Scope; productId?: string }) {
  const { state, hydrated } = useMarketplace()
  const basePath = scope === 'admin' ? '/admin/products' : '/owner/inventory'

  if (productId) {
    const product = state.products.find((item) => item.id === productId)
    if (!product) {
      if (!hydrated) {
        return (
          <div aria-busy="true" className="space-y-4">
            <p className="sr-only" role="status">
              Loading listing…
            </p>
            <Skeleton className="h-9 w-56 rounded-lg" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        )
      }
      return (
        <div>
          <BackLink href={basePath} />
          <EmptyState
            icon={PackageSearch}
            title="That listing no longer exists"
            description="It may have been deleted from the demo inventory. Head back to the list to pick another piece or create a new one."
            className="mt-5"
            action={
              <Link href={basePath} className={buttonStyles()}>
                Back to inventory
              </Link>
            }
          />
        </div>
      )
    }
    return <ProductFormFields key={product.id} scope={scope} product={product} basePath={basePath} />
  }

  return <ProductFormFields scope={scope} product={undefined} basePath={basePath} />
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to inventory
    </Link>
  )
}

function ProductFormFields({
  scope,
  product,
  basePath,
}: {
  scope: Scope
  product: Product | undefined
  basePath: string
}) {
  const { backend } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()

  const [values, setValues] = useState<FormState>(() =>
    product
      ? {
          name: product.name,
          brand: product.brand,
          category: product.category,
          condition: product.condition,
          size: product.size,
          price: String(product.price),
          originalPrice: product.originalPrice ? String(product.originalPrice) : '',
          stock: String(product.stock),
          location: product.location,
          collection: product.collection ?? '',
          description: product.description,
          tags: product.tags.join(', '),
          image: product.image,
          published: product.published,
        }
      : NEW_FORM,
  )
  const [extraImages] = useState<string[]>(() =>
    product ? product.images.filter((image) => image !== product.image) : [],
  )
  const [formError, setFormError] = useState<string | undefined>(undefined)
  const [uploadError, setUploadError] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const isArchived = Boolean(product?.archived)

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (formError) setFormError(undefined)
  }

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setUploadError('Choose an image file (JPG, PNG or WebP).')
      return
    }
    if (file.size > 1_200_000) {
      setUploadError('Keep the demo upload under 1.2 MB so it fits in browser storage.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setField('image', reader.result)
        setUploadError(undefined)
        toast('Photo attached to this listing (demo upload)', 'info')
      }
    }
    reader.onerror = () => setUploadError('Could not read that image file.')
    reader.readAsDataURL(file)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const payload: ProductInput = {
      name: values.name,
      brand: values.brand,
      category: values.category,
      condition: values.condition,
      size: values.size,
      price: Number(values.price),
      originalPrice: values.originalPrice.trim() === '' ? undefined : Number(values.originalPrice),
      stock: Number(values.stock),
      location: values.location,
      collection: values.collection === 'denim' ? 'denim' : undefined,
      description: values.description,
      tags: values.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      image: values.image,
      images: extraImages,
      published: values.published,
    }

    setSaving(true)
    setFormError(undefined)
    try {
      if (product) {
        await backend.updateProduct(product.id, payload)
        toast(`Saved ${payload.name.trim()}`)
      } else {
        const created = await backend.createProduct(payload)
        toast(`Created ${created.name}${payload.published ? ' — live in the shop' : ' as a draft'}`)
      }
      router.push(basePath)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save this listing.'
      setFormError(message)
      toast(message, 'error')
      setSaving(false)
    }
  }

  return (
    <div>
      <BackLink href={basePath} />
      <div className="mt-3">
        <PageHeading
          eyebrow={scope === 'admin' ? 'Product management' : 'Inventory'}
          title={product ? 'Edit listing' : 'Add a piece'}
          description={
            product
              ? `Update ${product.name}. Published changes reach the shopfront immediately in this demo.`
              : 'Describe the piece honestly, set the price and stock, choose a photo, then publish when it is ready.'
          }
        />
      </div>

      {isArchived && (
        <p className="mt-4 rounded-lg border-2 border-dashed border-line/40 bg-surface-raised p-3.5 text-sm font-semibold leading-relaxed">
          This listing is archived and hidden from the shop. Restore it from the inventory list
          before publishing it again.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        {formError && (
          <p
            role="alert"
            className="rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3.5 text-sm font-bold text-red-text"
          >
            {formError}
          </p>
        )}

        <section
          aria-labelledby="product-details-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="product-details-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            The piece
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Product name" htmlFor="product-name" className="sm:col-span-2">
              <input
                id="product-name"
                value={values.name}
                onChange={(event) => setField('name', event.target.value)}
                placeholder="e.g. Vintage Levi’s 501 straight jeans"
                className={inputClass}
              />
            </Field>

            <Field label="Brand" htmlFor="product-brand" hint="Write “Unbranded” if there is no label.">
              <input
                id="product-brand"
                value={values.brand}
                onChange={(event) => setField('brand', event.target.value)}
                placeholder="e.g. Levi’s"
                className={inputClass}
              />
            </Field>

            <Field label="Category" htmlFor="product-category">
              <SelectShell>
                <select
                  id="product-category"
                  value={values.category}
                  onChange={(event) => setField('category', event.target.value as Category)}
                  className={selectClass}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
              </SelectShell>
            </Field>

            <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
              <Field label="Size" htmlFor="product-size">
                <SelectShell>
                  <select
                    id="product-size"
                    value={values.size}
                    onChange={(event) => setField('size', event.target.value)}
                    className={selectClass}
                  >
                    {SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </Field>

              <Field label="Condition" htmlFor="product-condition">
                <SelectShell>
                  <select
                    id="product-condition"
                    value={values.condition}
                    onChange={(event) => setField('condition', event.target.value as Condition)}
                    className={selectClass}
                  >
                    {CONDITIONS.map((condition) => (
                      <option key={condition} value={condition}>
                        {condition}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </Field>

              <Field label="Price (GH₵)" htmlFor="product-price">
                <input
                  id="product-price"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={values.price}
                  onChange={(event) => setField('price', event.target.value)}
                  placeholder="e.g. 130"
                  className={inputClass}
                />
              </Field>

              <Field
                label="Original price (GH₵)"
                htmlFor="product-original-price"
                optional
                hint="Shows a saving badge."
              >
                <input
                  id="product-original-price"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={values.originalPrice}
                  onChange={(event) => setField('originalPrice', event.target.value)}
                  placeholder="e.g. 180"
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
              <Field label="Stock" htmlFor="product-stock">
                <input
                  id="product-stock"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.stock}
                  onChange={(event) => setField('stock', event.target.value)}
                  className={inputClass}
                />
              </Field>

              <Field label="Listed from" htmlFor="product-location">
                <SelectShell>
                  <select
                    id="product-location"
                    value={values.location}
                    onChange={(event) => setField('location', event.target.value)}
                    className={selectClass}
                  >
                    {LOCATIONS.map((location) => (
                      <option key={location} value={location}>
                        {location}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </Field>

              <Field label="Collection" htmlFor="product-collection">
                <SelectShell>
                  <select
                    id="product-collection"
                    value={values.collection}
                    onChange={(event) =>
                      setField('collection', event.target.value as FormState['collection'])
                    }
                    className={selectClass}
                  >
                    <option value="">None</option>
                    <option value="denim">The Denim Drop</option>
                  </select>
                </SelectShell>
              </Field>
            </div>

            <Field
              label="Description"
              htmlFor="product-description"
              className="sm:col-span-2"
              hint="Mention the fit, measurements and any marks — honesty sells faster."
            >
              <textarea
                id="product-description"
                value={values.description}
                onChange={(event) => setField('description', event.target.value)}
                placeholder="e.g. Proper 90s-era 501s with a soft fade. Waist measures 32 inches, inside leg 30 inches."
                className={`${textareaClass} min-h-28`}
              />
            </Field>

            <Field
              label="Tags"
              htmlFor="product-tags"
              optional
              hint="Comma separated — used by search. e.g. denim, jeans, levis, vintage"
              className="sm:col-span-2"
            >
              <input
                id="product-tags"
                value={values.tags}
                onChange={(event) => setField('tags', event.target.value)}
                placeholder="denim, jeans, levis, vintage"
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        <section
          aria-labelledby="product-photo-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="product-photo-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Photo
          </h2>
          <p className="mt-1 text-sm font-medium text-muted-foreground">
            Choose a photo from the stall library or upload your own. Portrait 4:5 looks best.
          </p>

          <div className="mt-4 flex flex-col gap-5 sm:flex-row">
            <div className="w-40 shrink-0">
              <div className="relative aspect-[4/5] overflow-hidden rounded-lg border-2 border-line/15 bg-line/5">
                <Image
                  src={values.image}
                  alt="Selected product photo preview"
                  fill
                  sizes="160px"
                  className="object-cover"
                />
              </div>
              <p className="mt-1.5 text-center text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                Selected photo
              </p>
            </div>

            <div className="min-w-0 flex-1">
              <div className="rounded-lg border-2 border-dashed border-line/30 bg-surface-raised p-3.5">
                <label
                  htmlFor="product-upload"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-line bg-surface px-3 py-2 text-sm font-extrabold text-foreground transition-colors hover:bg-gold hover:text-ink"
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                  Upload a photo
                </label>
                <input
                  id="product-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleUpload}
                  className="sr-only"
                />
                <p className="mt-2 text-xs font-semibold text-muted-foreground">
                  JPG, PNG or WebP up to 1.2 MB. Demo uploads stay in this browser; production
                  uploads go to Cloudflare R2 through the media worker.
                </p>
                {uploadError && (
                  <p className="mt-2 text-sm font-bold text-red-text">{uploadError}</p>
                )}
              </div>

              <div className="mt-4">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                  Photo library
                </p>
                <div className="mt-2 grid max-h-64 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
                  {PRODUCT_IMAGE_LIBRARY.map((image, index) => {
                    const active = values.image === image
                    return (
                      <button
                        key={image}
                        type="button"
                        onClick={() => setField('image', image)}
                        aria-pressed={active}
                        aria-label={`Use photo ${index + 1}: ${slugify(image.replace('/products/', ''))}`}
                        className={cn(
                          'relative aspect-[4/5] overflow-hidden rounded-md border-2 bg-line/5 transition-colors',
                          active ? 'border-line ring-2 ring-gold' : 'border-line/15 hover:border-line/60',
                        )}
                      >
                        <Image src={image} alt="" fill sizes="80px" className="object-cover" />
                        {active && (
                          <span className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full border border-line bg-gold text-ink">
                            <Check className="size-3" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="product-publish-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <h2
            id="product-publish-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Publishing
          </h2>
          <div className="mt-4">
            <Checkbox
              id="product-published"
              label="Publish this listing to the shop"
              description="Unchecked listings stay as drafts and are hidden from shoppers. Sold-out pieces stay visible with a “Sold” label."
              checked={values.published}
              onChange={(published) => setField('published', published)}
            />
          </div>

          <div className="mt-5 flex flex-col-reverse gap-2 border-t-2 border-line/10 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? 'Saving…' : product ? 'Save changes' : 'Create listing'}
            </Button>
            <Link href={basePath} className={buttonStyles({ variant: 'outline', size: 'lg' })}>
              Cancel
            </Link>
            {product && (
              <Link
                href={`/product/${product.id}`}
                className={buttonStyles({ variant: 'outline', size: 'lg' })}
              >
                Preview in shop
              </Link>
            )}
            {product && scope === 'admin' && (
              <Button
                variant="outline"
                size="lg"
                className="text-red-text sm:ml-auto"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete listing
              </Button>
            )}
          </div>
        </section>

        <p className="text-xs font-semibold text-muted-foreground">
          Demo product editor — changes are stored in this browser. Production writes to Supabase
          through the product service contract (see docs/FRONTEND_INTEGRATION.md).
        </p>
      </form>

      {product && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete this listing permanently?"
          description={`${product.name} will be removed from the catalogue, carts and saved lists. This cannot be undone in the demo.`}
          confirmLabel="Delete listing"
          onConfirm={async () => {
            try {
              await backend.deleteProduct(product.id)
              toast(`Deleted ${product.name}`, 'info')
              router.push(basePath)
            } catch (error) {
              toast(error instanceof Error ? error.message : 'Could not delete the listing.', 'error')
            }
          }}
        />
      )}
    </div>
  )
}

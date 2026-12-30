import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { useRouter } from '@/v0/shims/navigation'
import { ArrowLeft, ImagePlus, PackageSearch, Trash2, X } from 'lucide-react'

import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  GH_LOCATIONS,
  SIZE_OPTIONS,
} from '@/v0/lib/format'
import type { Category, Condition, Product, ProductImageRecord, ProductInput } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { ConfirmDialog } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import {
  Checkbox,
  Field,
  SelectShell,
  inputClass,
  selectClass,
  textareaClass,
} from '@/v0/components/ui-kit/field'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'
import { PageHeading } from './page-heading'

type Scope = 'owner' | 'admin'

const MAX_PHOTOS = 5
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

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
  description: string
  tags: string
  published: boolean
}

const NEW_FORM: FormState = {
  name: '',
  brand: '',
  category: "Women's Clothing",
  condition: 'Minted',
  size: 'M',
  price: '',
  originalPrice: '',
  stock: '1',
  location: 'Accra',
  description: '',
  tags: '',
  published: false,
}

function conditionOptions(): Condition[] {
  return CONDITIONS
}

export function ProductForm({ scope, productId }: { scope: Scope; productId?: string }) {
  const { adminData, ownerData, hydrated } = useMarketplace()
  const basePath = scope === 'admin' ? '/admin/products' : '/owner/inventory'
  const scopedProducts = scope === 'admin' ? adminData.products : ownerData.products

  if (productId) {
    const product = scopedProducts.find((item) => item.id === productId)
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
            description="It may have been deleted from the catalogue. Head back to the list to pick another piece or create a new one."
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
          description: product.description,
          tags: product.tags.join(', '),
          published: product.published,
        }
      : NEW_FORM,
  )
  const [existingPhotos, setExistingPhotos] = useState<ProductImageRecord[]>(
    () => product?.imageRecords ?? [],
  )
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([])
  const [newPhotos, setNewPhotos] = useState<{ file: File; preview: string }[]>([])
  const previewUrlsRef = useRef<string[]>([])
  const [formError, setFormError] = useState<string | undefined>(undefined)
  const [uploadError, setUploadError] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) URL.revokeObjectURL(url)
      previewUrlsRef.current = []
    }
  }, [])

  const isArchived = Boolean(product?.archived)

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (formError) setFormError(undefined)
  }

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    const remainingSlots = MAX_PHOTOS - existingPhotos.length - newPhotos.length
    if (remainingSlots <= 0) {
      setUploadError(`You can attach up to ${MAX_PHOTOS} photos per listing.`)
      return
    }

    const accepted: { file: File; preview: string }[] = []
    for (const file of files.slice(0, remainingSlots)) {
      if (!file.type.startsWith('image/')) {
        setUploadError('Choose an image file (JPG, PNG or WebP).')
        continue
      }
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        setUploadError('Each photo must be under 5 MB.')
        continue
      }
      const preview = URL.createObjectURL(file)
      previewUrlsRef.current.push(preview)
      accepted.push({ file, preview })
    }
    if (accepted.length > 0) {
      setNewPhotos((current) => [...current, ...accepted])
      setUploadError(undefined)
    }
  }

  function removeExistingPhoto(record: ProductImageRecord) {
    setExistingPhotos((current) => current.filter((photo) => photo.id !== record.id))
    setRemovedImageIds((current) =>
      current.includes(record.id) ? current : [...current, record.id],
    )
  }

  function removeNewPhoto(preview: string) {
    URL.revokeObjectURL(preview)
    previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== preview)
    setNewPhotos((current) => current.filter((photo) => photo.preview !== preview))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    if (existingPhotos.length + newPhotos.length === 0) {
      setFormError('Add at least one photo before saving this listing.')
      return
    }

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
      description: values.description,
      tags: values.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      image: existingPhotos[0]?.url ?? newPhotos[0]?.preview ?? product?.image ?? '',
      images: [
        ...existingPhotos.map((photo) => photo.url).filter((url): url is string => Boolean(url)),
        ...newPhotos.map((photo) => photo.preview),
      ],
      published: values.published,
      newFiles: newPhotos.map((photo) => photo.file),
      removedImageIds,
    }

    setSaving(true)
    setFormError(undefined)
    try {
      if (product) {
        await backend.updateProduct(product.id, payload, scope)
        toast(`Saved ${payload.name.trim()}`)
      } else {
        const created = await backend.createProduct(payload, scope)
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

  const photoCount = existingPhotos.length + newPhotos.length

  return (
    <div>
      <BackLink href={basePath} />
      <div className="mt-3">
        <PageHeading
          eyebrow={scope === 'admin' ? 'Product management' : 'Inventory'}
          title={product ? 'Edit listing' : 'Add a piece'}
          description={
            product
              ? `Update ${product.name}. Published changes reach the shopfront immediately.`
              : 'Describe the piece honestly, set the price and stock, add photos, then publish when it is ready.'
          }
        />
      </div>

      {isArchived && (
        <p className="mt-4 rounded-lg border-2 border-dashed border-line/40 bg-surface-raised p-3.5 text-sm font-semibold leading-relaxed">
          This listing is paused or archived and hidden from the shop. Restore it from the
          inventory list before publishing it again.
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
                    {conditionOptions().map((condition) => (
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
                  max={20}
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
                    {GH_LOCATIONS.map((location) => (
                      <option key={location} value={location}>
                        {location}
                      </option>
                    ))}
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
            Photos
          </h2>
          <p className="mt-1 text-sm font-medium text-muted-foreground">
            Upload up to {MAX_PHOTOS} photos. The first photo is used as the cover. Portrait 4:5
            looks best.
          </p>

          <div className="mt-4 rounded-lg border-2 border-dashed border-line/30 bg-surface-raised p-3.5">
            <label
              htmlFor="product-upload"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-line bg-surface px-3 py-2 text-sm font-extrabold text-foreground transition-colors hover:bg-gold hover:text-ink"
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              Upload photos
            </label>
            <input
              id="product-upload"
              type="file"
              accept="image/*"
              multiple
              onChange={handleUpload}
              className="sr-only"
            />
            <p className="mt-2 text-xs font-semibold text-muted-foreground">
              JPG, PNG or WebP up to 5 MB each. Photos are uploaded to Cloudflare R2 through the
              media worker when you save. {photoCount}/{MAX_PHOTOS} attached.
            </p>
            {uploadError && (
              <p role="alert" className="mt-2 text-sm font-bold text-red-text">
                {uploadError}
              </p>
            )}
          </div>

          {photoCount > 0 ? (
            <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {existingPhotos.map((record, index) => (
                <li key={`existing-${record.id}`} className="relative">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg border-2 border-line/15 bg-line/5">
                    {record.url ? (
                      <Image
                        src={record.url}
                        alt={`Listing photo ${index + 1}`}
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="grid h-full place-items-center px-2 text-center text-[11px] font-bold text-muted-foreground">
                        Photo
                      </span>
                    )}
                    {index === 0 && (
                      <span className="absolute left-1 top-1 rounded-md border border-line bg-gold px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-ink">
                        Cover
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExistingPhoto(record)}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full border-2 border-line bg-surface text-foreground shadow-hard-sm transition-colors hover:bg-red hover:text-red-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
              {newPhotos.map((photo, index) => (
                <li key={photo.preview} className="relative">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg border-2 border-line/15 bg-line/5">
                    <Image
                      src={photo.preview}
                      alt={`New photo ${existingPhotos.length + index + 1}`}
                      fill
                      sizes="160px"
                      className="object-cover"
                    />
                    {existingPhotos.length === 0 && index === 0 && (
                      <span className="absolute left-1 top-1 rounded-md border border-line bg-gold px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-ink">
                        Cover
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeNewPhoto(photo.preview)}
                    aria-label={`Remove new photo ${index + 1}`}
                    className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full border-2 border-line bg-surface text-foreground shadow-hard-sm transition-colors hover:bg-red hover:text-red-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-lg border-2 border-dashed border-line/30 p-4 text-sm font-medium text-muted-foreground">
              No photos attached yet. Add at least one before saving.
            </p>
          )}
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
              description="Unchecked listings are saved as drafts and hidden from shoppers. Sold-out pieces stay visible with a “Sold” label."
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
      </form>

      {product && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete this listing permanently?"
          description={`${product.name} will be removed from the catalogue. This cannot be undone.`}
          confirmLabel="Delete listing"
          onConfirm={async () => {
            try {
              await backend.deleteProduct(product.id, scope)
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

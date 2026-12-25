'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowRight, Check, ChevronDown, CircleAlert, X } from 'lucide-react'

import { formatPrice } from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

const CATEGORY_OPTIONS = ['Mixed bag', 'Women', 'Men', 'Kids', 'Shoes', 'Bags']
const AREA_OPTIONS = ['Accra', 'Kumasi', 'Tema', 'Takoradi', 'Elsewhere in Ghana']

const INPUT_CLASS =
  'h-11 w-full rounded-lg border-2 border-ink bg-paper px-3 text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-ink/65'

export function SellDialog() {
  const { sellOpen, setSellOpen } = useStorefront()

  return (
    <Dialog.Root open={sellOpen} onOpenChange={setSellOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/60 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-2 border-ink bg-paper text-ink shadow-hard-lg transition-[opacity,scale] duration-200 ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
          <SellForm onClose={() => setSellOpen(false)} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function SellForm({ onClose }: { onClose: () => void }) {
  const [values, setValues] = useState({
    what: '',
    category: CATEGORY_OPTIONS[0],
    price: '',
    area: AREA_OPTIONS[0],
  })
  const [errors, setErrors] = useState<{ what?: string; price?: string }>({})
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: { what?: string; price?: string } = {}
    const price = Number(values.price)

    if (values.what.trim().length < 3) {
      nextErrors.what = 'Tell us a little about what you are selling.'
    }
    if (values.price.trim() === '' || Number.isNaN(price) || price < 5 || price > 2000) {
      nextErrors.price = 'Enter a price between GH₵ 5 and GH₵ 2,000.'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) setSubmitted(true)
  }

  return (
    <div className="relative p-5 sm:p-6">
      <Dialog.Close
        aria-label="Close sell form"
        className="absolute right-3 top-3 grid size-10 place-items-center rounded-lg border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold"
      >
        <X className="size-5" aria-hidden="true" />
      </Dialog.Close>

      {submitted ? (
        <div className="pt-8 sm:pt-6">
          <span className="inline-grid size-12 place-items-center rounded-full border-2 border-ink bg-gold">
            <Check className="size-6" aria-hidden="true" />
          </span>
          <Dialog.Title className="mt-4 font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">
            That&apos;s your listing ready
          </Dialog.Title>
          <Dialog.Description className="mt-1.5 text-[15px] font-medium leading-relaxed text-ink/75">
            On the real THRIFTED, an agent would message you on WhatsApp within a day to arrange
            drop-off in {values.area}. Here is what you told us:
          </Dialog.Description>

          <dl className="mt-4 divide-y-2 divide-ink/10 rounded-lg border-2 border-ink/15 text-sm">
            <SummaryRow label="Items" value={values.what.trim()} />
            <SummaryRow label="Category" value={values.category} />
            <SummaryRow label="Asking price" value={`${formatPrice(Number(values.price))} per piece`} />
            <SummaryRow label="Pick-up area" value={values.area} />
          </dl>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-lg border-2 border-ink bg-gold text-[15px] font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            Done
          </button>
          <p className="mt-3 text-xs font-semibold text-ink/65">
            Prototype demo — nothing was sent or stored.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="pt-8 sm:pt-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green">
            Sell with THRIFTED
          </p>
          <Dialog.Title className="mt-1.5 font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">
            Clear some wardrobe space.
          </Dialog.Title>
          <Dialog.Description className="mt-1.5 text-[15px] font-medium leading-relaxed text-ink/75">
            Tell us what you are clearing out. We reply on WhatsApp with your nearest drop-off
            point in Accra or Kumasi.
          </Dialog.Description>

          <div className="mt-5 space-y-4">
            <Field label="What are you selling?" htmlFor="sell-what" error={errors.what} errorId="sell-what-error">
              <input
                id="sell-what"
                value={values.what}
                onChange={(event) => setValues({ ...values, what: event.target.value })}
                placeholder="e.g. Bag of jeans and shirts, sizes 32–34"
                aria-invalid={Boolean(errors.what)}
                aria-describedby={errors.what ? 'sell-what-error' : undefined}
                className={INPUT_CLASS}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="sell-category">
                <SelectShell>
                  <select
                    id="sell-category"
                    value={values.category}
                    onChange={(event) => setValues({ ...values, category: event.target.value })}
                    className={`${INPUT_CLASS} appearance-none pr-9`}
                  >
                    {CATEGORY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </Field>

              <Field
                label="Asking price per piece (GH₵)"
                htmlFor="sell-price"
                error={errors.price}
                errorId="sell-price-error"
              >
                <input
                  id="sell-price"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={2000}
                  step={5}
                  value={values.price}
                  onChange={(event) => setValues({ ...values, price: event.target.value })}
                  placeholder="e.g. 45"
                  aria-invalid={Boolean(errors.price)}
                  aria-describedby={errors.price ? 'sell-price-error' : undefined}
                  className={INPUT_CLASS}
                />
              </Field>
            </div>

            <Field label="Pick-up area" htmlFor="sell-area">
              <SelectShell>
                <select
                  id="sell-area"
                  value={values.area}
                  onChange={(event) => setValues({ ...values, area: event.target.value })}
                  className={`${INPUT_CLASS} appearance-none pr-9`}
                >
                  {AREA_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </SelectShell>
            </Field>
          </div>

          <button
            type="submit"
            className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg border-2 border-ink bg-ink text-[15px] font-extrabold text-paper shadow-hard-sm transition-transform focus-visible:outline-gold active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            Send listing request
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <p className="mt-3 text-xs font-semibold text-ink/65">
            Prototype form — nothing is sent or stored.
          </p>
        </form>
      )}
    </div>
  )
}

function SelectShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink"
        aria-hidden="true"
      />
    </div>
  )
}

function Field({
  label,
  htmlFor,
  error,
  errorId,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  errorId?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-extrabold">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={errorId}
          className="mt-1.5 flex items-start gap-1.5 text-sm font-bold text-red"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-3 py-2.5">
      <dt className="shrink-0 font-bold text-ink/70">{label}</dt>
      <dd className="text-right font-extrabold">{value}</dd>
    </div>
  )
}

'use client'

import { useState, type FormEvent } from 'react'
import { ArrowRight, Check } from 'lucide-react'

import { Button } from '@/components/ui-kit/button'
import { Modal } from '@/components/ui-kit/dialog'
import { Field, SelectShell, inputClass, selectClass, textareaClass } from '@/components/ui-kit/field'
import { useStoreChrome } from './store-chrome'

const CATEGORY_OPTIONS = ['Mixed bag', 'Women', 'Men', 'Kids', 'Shoes', 'Bags']
const AREA_OPTIONS = ['Accra', 'Kumasi', 'Tema', 'Takoradi', 'Elsewhere in Ghana']

type SellValues = {
  what: string
  category: string
  area: string
  phone: string
}

const EMPTY_VALUES: SellValues = {
  what: '',
  category: CATEGORY_OPTIONS[0],
  area: AREA_OPTIONS[0],
  phone: '',
}

/**
 * Sourcing desk request for the single-owner store. This is not seller
 * registration — it only collects a callback request for the buying team.
 */
export function SellDialog() {
  const { sellOpen, setSellOpen } = useStoreChrome()
  const [values, setValues] = useState<SellValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<Partial<Record<keyof SellValues, string>>>({})
  const [submitted, setSubmitted] = useState(false)

  function handleOpenChange(open: boolean) {
    setSellOpen(open)
    if (!open) {
      setSubmitted(false)
      setErrors({})
      setValues(EMPTY_VALUES)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Partial<Record<keyof SellValues, string>> = {}
    if (values.what.trim().length < 5) {
      nextErrors.what = 'Tell us a little about what you are clearing out.'
    }
    if (!/^[+0-9 ()-]{9,}$/.test(values.phone.trim())) {
      nextErrors.phone = 'Enter a phone number we can reach you on.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) setSubmitted(true)
  }

  return (
    <Modal
      open={sellOpen}
      onOpenChange={handleOpenChange}
      title={submitted ? 'That is with our buying desk' : 'Clear some wardrobe space.'}
      description={
        submitted
          ? 'On the real THRIFTED a buyer would call you to arrange drop-off.'
          : 'THRIFTED is a single-owner store: we buy good pre-loved pieces in bulk for the Friday drop. Tell us what you have and we will call you back.'
      }
      size="md"
    >
      {submitted ? (
        <div>
          <span className="inline-grid size-12 place-items-center rounded-full border-2 border-line bg-gold text-ink">
            <Check className="size-6" aria-hidden="true" />
          </span>
          <dl className="mt-4 divide-y-2 divide-line/10 rounded-lg border-2 border-line/20 text-sm">
            <SummaryRow label="Items" value={values.what.trim()} />
            <SummaryRow label="Category" value={values.category} />
            <SummaryRow label="Drop-off area" value={values.area} />
            <SummaryRow label="Phone" value={values.phone.trim()} />
          </dl>
          <Button variant="gold" size="lg" className="mt-5 w-full" onClick={() => handleOpenChange(false)}>
            Done
          </Button>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">
            Demo form — nothing was sent or stored.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-4">
            <Field
              label="What are you clearing out?"
              htmlFor="sell-what"
              error={errors.what}
              errorId="sell-what-error"
            >
              <textarea
                id="sell-what"
                value={values.what}
                onChange={(event) => setValues({ ...values, what: event.target.value })}
                placeholder="e.g. Bag of jeans and shirts, sizes 32–34, barely worn"
                aria-invalid={Boolean(errors.what)}
                aria-describedby={errors.what ? 'sell-what-error' : undefined}
                className={textareaClass}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="sell-category">
                <SelectShell>
                  <select
                    id="sell-category"
                    value={values.category}
                    onChange={(event) => setValues({ ...values, category: event.target.value })}
                    className={selectClass}
                  >
                    {CATEGORY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </SelectShell>
              </Field>

              <Field label="Drop-off area" htmlFor="sell-area">
                <SelectShell>
                  <select
                    id="sell-area"
                    value={values.area}
                    onChange={(event) => setValues({ ...values, area: event.target.value })}
                    className={selectClass}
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

            <Field
              label="Phone number"
              htmlFor="sell-phone"
              error={errors.phone}
              errorId="sell-phone-error"
              hint="We only call about this drop-off."
            >
              <input
                id="sell-phone"
                type="tel"
                inputMode="tel"
                value={values.phone}
                onChange={(event) => setValues({ ...values, phone: event.target.value })}
                placeholder="+233 24 000 0000"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'sell-phone-error' : 'sell-phone-hint'}
                className={inputClass}
              />
            </Field>
          </div>

          <Button type="submit" size="lg" className="mt-5 w-full">
            Send to the buying desk
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">
            Demo form — nothing is sent or stored.
          </p>
        </form>
      )}
    </Modal>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-3 py-2.5">
      <dt className="shrink-0 font-bold text-muted-foreground">{label}</dt>
      <dd className="text-right font-extrabold">{value}</dd>
    </div>
  )
}

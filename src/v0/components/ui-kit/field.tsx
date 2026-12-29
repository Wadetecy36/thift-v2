import type { ReactNode } from 'react'
import { ChevronDown, CircleAlert } from 'lucide-react'

import { cn } from '@/v0/lib/utils'

export const inputClass =
  'h-11 w-full rounded-lg border-2 border-line bg-surface px-3 text-[15px] font-semibold text-foreground placeholder:font-medium placeholder:text-muted-foreground transition-colors aria-[invalid=true]:border-red-text disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-muted-foreground'

export const textareaClass =
  'min-h-24 w-full rounded-lg border-2 border-line bg-surface px-3 py-2.5 text-[15px] font-medium leading-relaxed text-foreground placeholder:font-medium placeholder:text-muted-foreground transition-colors aria-[invalid=true]:border-red-text'

export const selectClass = `${inputClass} appearance-none pr-9`

export function Field({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  optional,
  className,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  errorId?: string
  hint?: string
  optional?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-extrabold">
        <span>{label}</span>
        {optional && <span className="text-xs font-semibold text-muted-foreground">Optional</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-xs font-semibold text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-sm font-bold text-red-text">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}

export function SelectShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      {children}
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground"
        aria-hidden="true"
      />
    </div>
  )
}

export function Checkbox({
  id,
  label,
  checked,
  onChange,
  description,
}: {
  id: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  description?: string
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-[var(--gold)]"
      />
      <span>
        <span className="block text-sm font-bold text-foreground">{label}</span>
        {description && (
          <span className="block text-xs font-medium text-muted-foreground">{description}</span>
        )}
      </span>
    </label>
  )
}

/** Two-option segmented control used for grid/list view and similar switches. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; icon?: ReactNode }[]
  onChange: (value: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border-2 border-line bg-surface p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-extrabold transition-colors',
              active ? 'bg-inverse text-inverse-foreground' : 'text-foreground hover:bg-line/10',
            )}
          >
            {option.icon}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

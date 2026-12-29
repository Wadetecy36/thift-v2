import { cn } from '@/v0/lib/utils'

export type ChartDatum = {
  label: string
  value: number
}

const FILL = {
  gold: 'bg-gold',
  green: 'bg-green',
  red: 'bg-red',
  ink: 'bg-foreground',
} as const

/**
 * Horizontal bar list. Every value is printed as text beside its bar, so the
 * chart is readable without colour and by screen readers.
 */
export function BarList({
  title,
  data,
  formatValue = (value) => value.toLocaleString('en-US'),
  tone = 'gold',
  emptyLabel = 'Nothing to show yet',
}: {
  title: string
  data: ChartDatum[]
  formatValue?: (value: number) => string
  tone?: keyof typeof FILL
  emptyLabel?: string
}) {
  const max = Math.max(1, ...data.map((item) => item.value))
  return (
    <figure>
      <figcaption className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
        {title}
      </figcaption>
      {data.length === 0 ? (
        <p className="mt-3 text-sm font-semibold text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {data.map((item) => (
            <li key={item.label} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-3">
              <span className="truncate text-xs font-bold text-foreground">{item.label}</span>
              <span
                aria-hidden="true"
                className="h-3 overflow-hidden rounded-full border-2 border-line/15 bg-line/10"
              >
                <span
                  className={cn('block h-full rounded-full', FILL[tone])}
                  style={{ width: `${Math.max(item.value > 0 ? 4 : 0, (item.value / max) * 100)}%` }}
                />
              </span>
              <span className="min-w-[3.5rem] text-right text-xs font-extrabold tabular-nums text-foreground">
                {formatValue(item.value)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  )
}

/**
 * Column chart for a short time series (for example revenue by week).
 * Accessible: each column carries its label and value as text.
 */
export function ColumnChart({
  title,
  data,
  formatValue = (value) => value.toLocaleString('en-US'),
  height = 176,
}: {
  title: string
  data: ChartDatum[]
  formatValue?: (value: number) => string
  height?: number
}) {
  const max = Math.max(1, ...data.map((item) => item.value))
  return (
    <figure>
      <figcaption className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
        {title}
      </figcaption>
      <div className="mt-4 flex items-end gap-2 sm:gap-3" style={{ height }}>
        {data.map((item) => (
          <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
            <span className="text-center text-[10px] font-extrabold tabular-nums text-muted-foreground">
              {formatValue(item.value)}
            </span>
            <span
              aria-hidden="true"
              className="mx-auto w-full max-w-12 rounded-t-md border-2 border-line bg-gold"
              style={{ height: `${Math.max(3, (item.value / max) * 100)}%` }}
            />
            <span className="truncate text-center text-[10px] font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </figure>
  )
}

import { cn } from '@/lib/utils'
import { GarmentRail } from './garment-rail'

export function InlineBrandLoader({ label, className }: { label: string; className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex flex-col items-center gap-3 text-center', className)}
    >
      <span className="sr-only">{label}</span>
      <GarmentRail className="h-20 w-auto" />
      <p
        aria-hidden="true"
        className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted-foreground"
      >
        {label}
      </p>
    </div>
  )
}

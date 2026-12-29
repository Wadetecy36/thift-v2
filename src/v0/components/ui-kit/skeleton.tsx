import { cn } from '@/v0/lib/utils'

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg border-2 border-line/10 bg-line/10', className)}
    />
  )
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col">
      <Skeleton className="aspect-[4/5] w-full" />
      <Skeleton className="mt-3 h-3 w-2/5 rounded-md" />
      <Skeleton className="mt-2 h-4 w-11/12 rounded-md" />
      <Skeleton className="mt-3 h-5 w-1/2 rounded-md" />
    </div>
  )
}

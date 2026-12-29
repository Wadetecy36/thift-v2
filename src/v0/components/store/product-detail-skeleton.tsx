import { Skeleton } from '@/v0/components/ui-kit/skeleton'

export function ProductDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9" aria-busy="true">
      <p className="sr-only" role="status">
        Loading this piece…
      </p>
      <Skeleton className="h-3 w-40 rounded-md" />
      <div className="mt-5 grid gap-8 lg:grid-cols-12 lg:gap-10">
        <Skeleton className="aspect-[4/5] w-full rounded-xl lg:col-span-6" />
        <div className="space-y-3 lg:col-span-6">
          <Skeleton className="h-3 w-32 rounded-md" />
          <Skeleton className="h-10 w-4/5 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    </div>
  )
}

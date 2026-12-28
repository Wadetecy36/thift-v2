import { ProductCardSkeleton, Skeleton } from '@/components/ui-kit/skeleton'

export default function ShopLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9" aria-busy="true">
      <p className="sr-only" role="status">
        Loading the catalogue…
      </p>
      <Skeleton className="h-3 w-24 rounded-md" />
      <Skeleton className="mt-4 h-9 w-64 rounded-lg" />
      <div className="mt-8 flex flex-col gap-8 lg:flex-row">
        <div className="hidden w-56 shrink-0 space-y-4 lg:block">
          <Skeleton className="h-6 w-24 rounded-md" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex gap-2">
            <Skeleton className="h-11 w-full max-w-xs" />
            <Skeleton className="ml-auto h-11 w-40" />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

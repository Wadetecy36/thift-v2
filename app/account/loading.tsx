import { Skeleton } from '@/components/ui-kit/skeleton'

export default function AccountLoading() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        Loading your account…
      </p>
      <Skeleton className="h-3 w-24 rounded-md" />
      <Skeleton className="mt-2 h-9 w-72 rounded-lg" />
      <Skeleton className="mt-3 h-4 w-full max-w-md rounded-md" />
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-xl" />
        ))}
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </div>
  )
}

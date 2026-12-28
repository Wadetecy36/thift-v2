import { Skeleton } from '@/components/ui-kit/skeleton'

export default function AuthLoading() {
  return (
    <div className="w-full max-w-md" aria-busy="true">
      <p className="sr-only" role="status">
        Loading the THRIFTED account form…
      </p>
      <div className="rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm sm:p-6">
        <Skeleton className="h-3 w-24 rounded-md" />
        <Skeleton className="mt-2 h-9 w-56 rounded-lg" />
        <Skeleton className="mt-3 h-4 w-full rounded-md" />
        <Skeleton className="mt-6 h-11 w-full" />
        <Skeleton className="mt-4 h-11 w-full" />
        <Skeleton className="mt-4 h-11 w-full" />
      </div>
    </div>
  )
}

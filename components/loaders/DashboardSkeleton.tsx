import { Skeleton } from '@/components/ui/skeleton'

export function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="mx-auto max-w-[1360px] px-4 py-8 page-sm:px-8 page-xl:p-14"
    >
      <Skeleton className="mb-12 h-12 w-48" />
      <Skeleton className="mb-6 h-7 w-44" />
      {[0, 1].map((key) => (
        <Skeleton key={key} className="my-4 h-24" />
      ))}
      <Skeleton className="mt-12 mb-6 h-7 w-40" />
      {[0, 1, 2, 3].map((key) => (
        <Skeleton key={key} className="my-3 h-12" />
      ))}
    </div>
  )
}

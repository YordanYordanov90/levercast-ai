import { Skeleton } from '@/components/ui/skeleton'

export function PostsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading posts"
      className="mx-auto max-w-[1360px] px-4 py-8 page-sm:px-8 page-xl:p-14"
    >
      <Skeleton className="mb-12 h-12 w-36" />
      <Skeleton className="mb-6 h-9 w-full max-w-sm" />
      {[0, 1, 2, 3, 4].map((key) => (
        <div key={key} className="flex items-center justify-between gap-4 border-b py-5">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-6 w-1/4" />
        </div>
      ))}
    </div>
  )
}

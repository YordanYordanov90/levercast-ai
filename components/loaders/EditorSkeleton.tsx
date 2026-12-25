import { Skeleton } from '@/components/ui/skeleton'

export function EditorSkeleton() {
  return (
    <div role="status" aria-label="Loading editor">
      <Skeleton className="mb-8 h-12" />
      <div className="grid gap-8 page-lg:grid-cols-2">
        <div>
          <Skeleton className="mb-5 h-10 w-2/3" />
          <Skeleton className="h-52" />
        </div>
        <Skeleton className="hidden h-80 page-lg:block" />
      </div>
    </div>
  )
}

import Link from 'next/link'
import { count, desc, eq, and } from 'drizzle-orm'
import { ArrowRight, FileText, Plus } from 'lucide-react'

import { postStatusStyle } from '@/components/posts/status-style'
import { Button } from '@/components/ui/button'
import { ensureUser } from '@/lib/auth/ensure-user'
import { db } from '@/lib/db'
import { posts } from '@/lib/db/schema'
import { rowToPost } from '@/lib/mappers/post-mapper'
import { PlatformIcon } from '@/components/platform/PlatformIcon'

function updatedLabel(value: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000))
  if (!minutes) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default async function DashboardPage() {
  const user = await ensureUser()
  const owned = eq(posts.userId, user.id)
  const [counts, drafts, activity] = await Promise.all([
    db.select({ status: posts.status, total: count() }).from(posts).where(owned).groupBy(posts.status),
    db
      .select()
      .from(posts)
      .where(and(owned, eq(posts.status, 'draft')))
      .orderBy(desc(posts.updatedAt), desc(posts.id))
      .limit(2),
    db.select().from(posts).where(owned).orderBy(desc(posts.updatedAt), desc(posts.id)).limit(6),
  ])
  const total = counts.reduce((sum, row) => sum + row.total, 0)
  const draftCount = counts.find((row) => row.status === 'draft')?.total ?? 0
  const published = counts.find((row) => row.status === 'published')?.total ?? 0
  const pending = counts.find((row) => row.status === 'pending')?.total ?? 0
  const resume = drafts.map(rowToPost)
  const recent = activity
    .filter((row) => !resume.some((draft) => draft.id === row.id))
    .slice(0, 4)
    .map(rowToPost)
  const now = new Date().getTime()
  const columns =
    'grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 page-lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]'

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 page-sm:px-8 page-xl:px-14 page-xl:pt-14 page-xl:pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold page-xl:text-[3.25rem] page-xl:leading-tight">Dashboard</h1>
        <Button asChild size="lg" className="page-xl:h-14 page-xl:px-7 page-xl:text-xl">
          <Link href="/edit-post">
            <Plus aria-hidden="true" className="size-5" />
            {total ? 'New post' : 'Start your first post'}
          </Link>
        </Button>
      </header>
      {!total && (
        <p className="mt-10 text-muted-foreground">
          Start with a rough idea. Your saved drafts will appear here.
        </p>
      )}
      {resume.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-3 text-xl font-semibold page-xl:text-3xl">Continue writing</h2>
          {resume.map((post) => (
            <Link
              key={post.id}
              href={`/edit-post?id=${post.id}`}
              className="flex items-center gap-4 border-b py-6 hover:bg-muted/50 page-xl:gap-6"
            >
              <span className="hidden rounded-xl bg-sidebar p-4 page-sm:block">
                <FileText aria-hidden="true" className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-semibold page-xl:text-[1.625rem]">{post.title}</h3>
                <p className="my-1 truncate text-muted-foreground page-xl:text-xl">{post.excerpt}</p>
                <time dateTime={post.updatedAt} className="text-sm text-muted-foreground page-xl:text-base">
                  Edited {updatedLabel(post.updatedAt, now)}
                </time>
              </div>
              <span className="flex items-center gap-2 font-medium page-xl:text-xl">
                Resume <ArrowRight aria-hidden="true" className="size-5" />
              </span>
            </Link>
          ))}
        </section>
      )}
      {recent.length > 0 && (
        <section className="mt-12">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold page-xl:text-3xl">Recent activity</h2>
            <Link
              href="/posts"
              className="flex items-center gap-2 text-muted-foreground hover:underline page-xl:text-lg"
            >
              View all <ArrowRight aria-hidden="true" className="size-5" />
            </Link>
          </div>
          <div
            aria-hidden="true"
            className={`${columns} hidden border-b py-3 font-medium text-muted-foreground page-lg:grid`}
          >
            <span>Post</span>
            <span>Platforms</span>
            <span>Status</span>
            <span>Updated</span>
          </div>
          {recent.map((post) => (
            <Link
              key={post.id}
              href={`/edit-post?id=${post.id}`}
              className={`${columns} grid border-b py-4 text-sm hover:bg-muted/50 page-xl:text-xl`}
            >
              <span className="col-span-2 truncate font-medium page-lg:col-auto">{post.title}</span>
              <span className="flex gap-3">
                {post.platforms.map(({ name }) => (
                  <span key={name}>
                    <span className="sr-only">{name === 'linkedin' ? 'LinkedIn' : 'X'} version</span>
                    <PlatformIcon platform={name} className="size-5 page-xl:size-6" />
                  </span>
                ))}
                {!post.platforms.length && <span className="text-muted-foreground">—</span>}
              </span>
              <span className="flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full ${postStatusStyle[post.status].dot}`}
                />
                {postStatusStyle[post.status].label}
              </span>
              <time className="col-span-2 text-muted-foreground page-lg:col-auto" dateTime={post.updatedAt}>
                {updatedLabel(post.updatedAt, now)}
              </time>
            </Link>
          ))}
        </section>
      )}
      {total > 0 && (
        <footer className="mt-8 flex flex-wrap gap-x-6 gap-y-2 tabular-nums text-muted-foreground page-xl:text-lg">
          <span>
            {total} {total === 1 ? 'post' : 'posts'}
          </span>
          <span>
            {draftCount} {draftCount === 1 ? 'draft' : 'drafts'}
          </span>
          <span>{published} published</span>
          {pending > 0 && <span>{pending} pending</span>}
        </footer>
      )}
    </div>
  )
}

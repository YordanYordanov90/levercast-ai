'use client'

import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import Link from 'next/link'

import { Plus } from 'lucide-react'
import { WorkspacePage } from '@/components/ui/WorkspacePage'
import { PostCard } from '@/components/posts/PostCard'
import { fetchJson, fetchJsonWithMeta, type ListMeta } from '@/lib/api/fetch-json'
import type { Post, PostStatus } from '@/types/post'
import { Button } from '@/components/ui/button'

interface PostsViewProps {
  initialPosts: Post[]
  initialMeta: ListMeta
}

export function PostsView({ initialPosts, initialMeta }: PostsViewProps) {
  const router = useRouter()
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all')
  const [posts, setPosts] = useState(initialPosts)
  const [meta, setMeta] = useState(initialMeta)
  const [pageError, setPageError] = useState<string | null>(null)
  const [loadingPage, setLoadingPage] = useState(false)

  const syncFirstPage = useEffectEvent(() => {
    if (statusFilter !== 'all' || meta.offset !== 0) return
    setPosts(initialPosts)
    setMeta(initialMeta)
  })
  useEffect(() => {
    syncFirstPage()
  }, [initialPosts, initialMeta])

  const loadPage = useCallback(
    async (offset: number, status: PostStatus | 'all') => {
      setLoadingPage(true)
      setPageError(null)
      try {
        const params = new URLSearchParams({
          limit: String(initialMeta.limit),
          offset: String(offset),
        })
        if (status !== 'all') params.set('status', status)
        const page = await fetchJsonWithMeta<Post[]>(`/api/posts?${params.toString()}`)
        setStatusFilter(status)
        setPosts(page.data)
        if (page.meta) setMeta(page.meta)
      } catch (e) {
        setPageError(e instanceof Error ? e.message : 'Failed to load posts')
      } finally {
        setLoadingPage(false)
      }
    },
    [initialMeta.limit],
  )

  const handleDelete = useCallback(
    async (postId: string) => {
      try {
        await fetchJson<{ id: string }>(`/api/posts/${postId}`, { method: 'DELETE' })
        const offset = posts.length === 1 ? Math.max(0, meta.offset - meta.limit) : meta.offset
        setPosts((prev) => prev.filter((post) => post.id !== postId))
        setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }))
        await loadPage(offset, statusFilter)
        router.refresh()
        toast.success('Post deleted')
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to delete post')
      }
    },
    [router, posts, meta.offset, meta.limit, statusFilter, loadPage],
  )

  return (
    <WorkspacePage
      title="Posts"
      actions={
        <Button asChild size="lg" className="page-xl:h-14 page-xl:px-7 page-xl:text-xl">
          <Link href="/edit-post">
            <Plus aria-hidden="true" />
            New post
          </Link>
        </Button>
      }
    >
      <div
        className="flex flex-wrap gap-x-4 border-b page-sm:gap-x-8"
        role="group"
        aria-label="Filter posts by status"
      >
        {(['all', 'draft', 'published', 'pending'] as const).map((status) => (
          <button
            key={status}
            type="button"
            disabled={loadingPage}
            onClick={() => void loadPage(0, status)}
            aria-pressed={statusFilter === status}
            className="border-b-[3px] border-transparent py-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground page-sm:text-base"
          >
            {{ all: 'All', draft: 'Drafts', published: 'Published', pending: 'Pending' }[status]}
          </button>
        ))}
      </div>
      <div aria-busy={loadingPage}>
        {posts.length > 0 && (
          <>
            <div
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,2fr)_1fr_1fr_1fr] gap-x-3 border-b py-4 pr-11 text-sm font-medium text-muted-foreground page-lg:grid"
            >
              <span>Post</span>
              <span>Platforms</span>
              <span>Status</span>
              <span>Updated</span>
            </div>
            <ul>
              {posts.map((post) => (
                <PostCard key={post.id} post={post} disabled={loadingPage} onDelete={handleDelete} />
              ))}
            </ul>
          </>
        )}
        {loadingPage && (
          <p role="status" className="py-5 text-muted-foreground">
            Loading posts…
          </p>
        )}
        {!loadingPage && !pageError && posts.length === 0 && (
          <p className="py-12 text-muted-foreground">
            {statusFilter === 'all' ? 'Start a new post to see it here.' : 'No posts with this status.'}
          </p>
        )}
      </div>

      {pageError && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {pageError}
        </p>
      )}

      {meta.total > meta.limit && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing {meta.total === 0 ? 0 : meta.offset + 1}–{meta.offset + posts.length} of {meta.total}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loadingPage || meta.offset === 0}
              onClick={() => void loadPage(Math.max(0, meta.offset - meta.limit), statusFilter)}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loadingPage || !meta.hasMore}
              onClick={() => void loadPage(meta.offset + meta.limit, statusFilter)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </WorkspacePage>
  )
}

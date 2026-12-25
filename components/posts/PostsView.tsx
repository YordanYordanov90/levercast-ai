'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import Link from 'next/link'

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

  useEffect(() => {
    setPosts(initialPosts)
    setMeta(initialMeta)
  }, [initialPosts, initialMeta])

  const loadPage = useCallback(async (offset: number, status: PostStatus | 'all') => {
    setLoadingPage(true)
    setPageError(null)
    try {
      const params = new URLSearchParams({
        limit: String(initialMeta.limit),
        offset: String(offset),
      })
      if (status !== 'all') params.set('status', status)
      const page = await fetchJsonWithMeta<Post[]>(`/api/posts?${params.toString()}`)
      setPosts(page.data)
      if (page.meta) setMeta(page.meta)
    } catch (e) {
      setPageError(e instanceof Error ? e.message : 'Failed to load posts')
    } finally {
      setLoadingPage(false)
    }
  }, [initialMeta.limit])

  const filteredPosts = posts

  const handleDelete = useCallback(async (postId: string) => {
    try {
      await fetchJson<{ id: string }>(`/api/posts/${postId}`, { method: 'DELETE' })
      const remaining = posts.filter((p) => p.id !== postId)
      if (remaining.length === 0 && meta.offset > 0) {
        await loadPage(Math.max(0, meta.offset - meta.limit), statusFilter)
      } else {
        setPosts(remaining)
        setMeta((prev) => ({
          ...prev,
          total: Math.max(0, prev.total - 1),
          hasMore: prev.offset + remaining.length < prev.total - 1,
        }))
      }
      router.refresh()
      toast.success('Post deleted')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to delete post')
    }
  }, [router, posts, meta.offset, meta.limit, statusFilter, loadPage])

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Recent Posts</h1>
          <p className="text-muted-foreground">Manage your published and draft content</p>
        </div>
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link href="/edit-post">+ New Post</Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filter posts by status">
        {(['all', 'draft', 'pending', 'published'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => {
              setStatusFilter(status)
              void loadPage(0, status)
            }}
            aria-pressed={statusFilter === status}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              statusFilter === status
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted hover:bg-accent'
            }`}
          >
            {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredPosts.map((post) => (
          <PostCard key={post.id} post={post} onDelete={handleDelete} />
        ))}
      </div>

      {filteredPosts.length === 0 && (
        <div className="text-center py-12">
          <p className="text-muted-foreground">No posts found</p>
        </div>
      )}

      {pageError && (
        <p className="mt-4 text-sm text-destructive" role="alert">{pageError}</p>
      )}

      {meta.total > meta.limit && (
        <div className="mt-6 flex items-center justify-between gap-3">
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
    </div>
  )
}

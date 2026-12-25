'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { MoreVertical, Trash2 } from 'lucide-react'
import { Post } from '@/types/post'
import { cn } from '@/lib/utils'
import { postStatusStyle } from './status-style'

function deliveryStatusHint(post: Post): string | null {
  const destinations = post.publication?.destinations ?? []
  if (destinations.length === 0) return null
  if (destinations.some((d) => d.outcome === 'failed')) return 'Delivery incomplete'
  if (destinations.some((d) => d.outcome === 'uncertain' || d.outcome === 'in_progress')) {
    return 'Verify delivery'
  }
  return null
}

interface PostCardProps {
  post: Post
  onDelete?: (postId: string) => void | Promise<void>
}

export function PostCard({ post, onDelete }: PostCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowMenu(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const handleDelete = async () => {
    if (onDelete) {
      await onDelete(post.id)
    }
    setShowMenu(false)
  }

  const deliveryHint = deliveryStatusHint(post)

  return (
    <div className={cn(
      'relative group rounded-xl border border-border bg-card p-5 border-l-2 transition-all duration-200',
      'hover:shadow-lg hover:-translate-y-0.5',
      postStatusStyle[post.status].border
    )}>
      <Link
        href={`/edit-post?id=${post.id}`}
        className="absolute inset-0 z-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
        aria-label={`Edit post: ${post.title}`}
      />

      <div className="relative z-10 flex items-start justify-between gap-2 mb-2">
        <h3 className="font-medium line-clamp-1 flex-1 min-w-0">{post.title}</h3>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium transition-transform duration-200 ease-out',
              postStatusStyle[post.status].badge
            )}
          >
            {postStatusStyle[post.status].label}
          </span>
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu) }}
              className={cn(
                'p-1.5 rounded-md transition-all duration-200',
                'opacity-0 group-hover:opacity-100 focus:opacity-100',
                'w-0 group-hover:w-auto overflow-hidden group-hover:overflow-visible',
                'hover:bg-accent hover:text-accent-foreground',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                showMenu && 'opacity-100 bg-accent w-auto overflow-visible'
              )}
              aria-label="More options"
              aria-expanded={showMenu}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-full mt-1 w-32 rounded-md border border-border bg-popover shadow-lg z-20 animate-in fade-in-0 zoom-in-95 duration-100">
                <button
                  type="button"
                  onClick={handleDelete}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2 text-sm',
                    'text-destructive hover:bg-destructive/10',
                    'transition-colors rounded-md',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  )}
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="relative z-10 text-sm text-muted-foreground line-clamp-2 mb-3">
        {post.excerpt}
      </p>
      {deliveryHint && (
        <p className="relative z-10 text-xs text-amber-700 dark:text-amber-400 mb-2">{deliveryHint}</p>
      )}

      <div className="relative z-10 flex items-center gap-2 text-xs text-muted-foreground">
        <div className="flex gap-1">
          {post.platforms.map((p) => (
            <span
              key={p.name}
              className="rounded bg-muted px-1.5 py-0.5 capitalize"
            >
              {p.name}
            </span>
          ))}
        </div>
        <span className="ml-auto">
          {new Date(post.updatedAt).toLocaleDateString()}
        </span>
      </div>
    </div>
  )
}
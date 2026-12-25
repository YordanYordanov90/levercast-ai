'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { MoreHorizontal, Trash2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { Post } from '@/types/post'
import { Button } from '@/components/ui/button'
import { PlatformIcon } from '@/components/platform/PlatformIcon'
import { postStatusStyle } from './status-style'

function deliveryStatusHint(post: Post) {
  const destinations = post.publication?.destinations ?? []
  if (destinations.some((d) => d.outcome === 'failed')) return 'Delivery incomplete'
  if (destinations.some((d) => d.outcome === 'uncertain' || d.outcome === 'in_progress'))
    return 'Verify delivery'
}

export function PostCard({
  post,
  onDelete,
  disabled,
}: {
  post: Post
  onDelete: (id: string) => Promise<void>
  disabled: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [deleting, setDeleting] = useState(false)
  const hint = deliveryStatusHint(post)

  async function remove() {
    setDeleting(true)
    try {
      await onDelete(post.id)
    } finally {
      setDeleting(false)
      dialog.current?.close()
    }
  }

  return (
    <li className="flex items-center gap-2 border-b hover:bg-muted/50">
      <Link
        href={`/edit-post?id=${post.id}`}
        className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-5 page-lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]"
      >
        <div className="col-span-2 min-w-0 page-lg:col-auto">
          <h2 className="truncate text-base font-semibold page-xl:text-xl">
            <span className="sr-only">Edit post: </span>
            {post.title}
          </h2>
          <p className="mt-1 truncate text-sm text-muted-foreground">{post.excerpt}</p>
        </div>
        <div className="flex gap-3">
          {post.platforms.map(({ name }) => (
            <span key={name}>
              <PlatformIcon platform={name} className="size-5" />
              <span className="sr-only">{name === 'linkedin' ? 'LinkedIn' : 'X'} version</span>
            </span>
          ))}
          {!post.platforms.length && <span className="text-muted-foreground">—</span>}
        </div>
        <div className="text-sm page-xl:text-base">
          <span className="flex items-center gap-2">
            <span className={`size-2.5 rounded-full ${postStatusStyle[post.status].dot}`} />
            {postStatusStyle[post.status].label}
          </span>
          {hint && <span className="text-xs text-ember">{hint}</span>}
        </div>
        <time
          dateTime={post.updatedAt}
          className="col-span-2 text-sm text-muted-foreground page-lg:col-auto page-xl:text-base"
        >
          {new Date(post.updatedAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
          })}
        </time>
      </Link>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button
            ref={trigger}
            type="button"
            disabled={disabled}
            variant="ghost"
            size="icon"
            aria-label={`More options for ${post.title}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-50 rounded-lg border bg-popover p-1 shadow-lg"
            onCloseAutoFocus={(event) => {
              if (dialog.current?.open) event.preventDefault()
            }}
          >
            <DropdownMenu.Item
              className="flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-sm text-destructive focus:bg-muted"
              onSelect={() => dialog.current?.showModal()}
            >
              <Trash2 className="size-4" />
              Delete post
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <dialog
        ref={dialog}
        aria-labelledby={`delete-${post.id}`}
        onClose={() => trigger.current?.focus()}
        onCancel={(event) => {
          if (deleting) event.preventDefault()
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-card p-6 text-foreground backdrop:bg-black/60"
      >
        <h2 id={`delete-${post.id}`} className="text-xl font-semibold">
          Delete “{post.title}”?
        </h2>
        <p className="mt-3 text-muted-foreground">
          This permanently deletes the post from Levercast. Published copies on LinkedIn and X will stay
          online.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={deleting} onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={deleting} onClick={remove}>
            {deleting ? 'Deleting…' : 'Delete post'}
          </Button>
        </div>
      </dialog>
    </li>
  )
}

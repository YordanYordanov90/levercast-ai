'use client'

import Image from 'next/image'
import { Pencil } from 'lucide-react'
import { useRef } from 'react'
import { initialsFromDisplayName } from '@/lib/utils'
import { LINKEDIN_TEXT_MAX, TWITTER_TEXT_MAX } from '@/lib/platforms/text-limits'
import type { PlatformId } from '@/components/platform/PlatformToggle'

export interface PreviewProps {
  content: string
  onChange: (content: string) => void
  authorName: string
  authorAvatarUrl?: string
}

export function PlatformPreview({
  platform,
  byline,
  content,
  onChange,
  authorName,
  authorAvatarUrl,
}: PreviewProps & { platform: PlatformId; byline?: string }) {
  const field = useRef<HTMLTextAreaElement>(null)
  const label = platform === 'linkedin' ? 'LinkedIn' : 'X'
  const limit = platform === 'linkedin' ? LINKEDIN_TEXT_MAX : TWITTER_TEXT_MAX
  const length = content.trim().length
  const over = length > limit

  return (
    <div className="rounded-xl border bg-card p-5 dark:border-input page-xl:p-7">
      <div className="flex items-center gap-3">
        {authorAvatarUrl ? (
          <Image
            src={authorAvatarUrl}
            alt=""
            width={56}
            height={56}
            className="size-11 shrink-0 rounded-full object-cover page-xl:size-14"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-muted font-medium page-xl:size-14"
          >
            {initialsFromDisplayName(authorName)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold page-xl:text-xl">{authorName}</p>
          {byline && <p className="truncate text-sm text-muted-foreground">{byline}</p>}
        </div>
        <button
          type="button"
          className="rounded-md p-2 text-muted-foreground hover:bg-muted"
          aria-label={`Focus ${label} editor`}
          onClick={() => field.current?.focus()}
        >
          <Pencil className="size-5" />
        </button>
      </div>
      <textarea
        ref={field}
        value={content}
        onChange={(event) => onChange(event.target.value)}
        placeholder={`Write your ${label} version…`}
        aria-label={`Edit ${label} content`}
        aria-describedby={`${platform}-count`}
        aria-invalid={over}
        className="mt-6 block max-h-[50dvh] min-h-48 w-full resize-y rounded bg-transparent text-lg leading-relaxed [field-sizing:content] page-xl:text-2xl page-xl:leading-relaxed"
      />
      <p
        id={`${platform}-count`}
        className={`mt-3 text-right text-sm tabular-nums ${over ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {over && 'Over limit · '}
        {length} / {limit}
      </p>
    </div>
  )
}

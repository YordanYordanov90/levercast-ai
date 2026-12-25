'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { ArrowRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DropdownMenu } from 'radix-ui'
import type { Template } from '@/types/template'

interface TemplateCardProps {
  template: Template
  onEdit?: (t: Template) => void
  onDeleteRequest?: (t: Template) => void
}

export function TemplateCard({ template, onEdit, onDeleteRequest }: TemplateCardProps) {
  const trigger = useRef<HTMLButtonElement>(null)
  const pendingAction = useRef<((template: Template) => void) | null>(null)
  const canManage = !template.isSystem && onEdit && onDeleteRequest

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 page-sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">{template.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{template.category}</p>
        </div>
        {canManage && (
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <Button
                ref={trigger}
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`More options for ${template.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                collisionPadding={8}
                className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-36 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg"
                onCloseAutoFocus={(event) => {
                  const action = pendingAction.current
                  if (!action) return
                  pendingAction.current = null
                  event.preventDefault()
                  trigger.current?.focus()
                  action(template)
                }}
              >
                <DropdownMenu.Item
                  className="flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-sm focus:bg-muted"
                  onSelect={() => {
                    pendingAction.current = onEdit
                  }}
                >
                  <Pencil className="size-4" /> Edit
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-sm text-destructive focus:bg-muted"
                  onSelect={() => {
                    pendingAction.current = onDeleteRequest
                  }}
                >
                  <Trash2 className="size-4" /> Delete
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>

      {template.description && (
        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {template.description}
        </p>
      )}
      <div className="flex-1 border-y py-4">
        <p className="line-clamp-4 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
          {template.content}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {template.isSystem ? 'Built-in' : 'Personal'}
          {template.platforms.map((platform) => (
            <span key={platform}> · {platform === 'linkedin' ? 'LinkedIn' : 'X'}</span>
          ))}
        </p>
        <Button variant="link" asChild className="px-0 text-ember">
          <Link href={`/edit-post?template=${template.id}`}>
            Use template <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Template } from '@/types/template'

interface TemplateCardProps {
  template: Template
  onEdit?: (t: Template) => void
  onDeleteRequest?: (t: Template) => void
}

export function TemplateCard({ template, onEdit, onDeleteRequest }: TemplateCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const canManage = !template.isSystem && onEdit && onDeleteRequest

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }
    if (!showMenu) return
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showMenu])

  const toggleMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setShowMenu((open) => !open)
  }

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">{template.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{template.category}</p>
        </div>
        {canManage && (
          <div
            ref={menuRef}
            onKeyDown={(event) => {
              if (showMenu && event.key === 'Escape') {
                setShowMenu(false)
                event.currentTarget.querySelector('button')?.focus()
              }
            }}
            className="relative shrink-0"
          >
            <button
              type="button"
              onClick={toggleMenu}
              className={cn(
                'p-2 rounded-md transition-colors',
                'hover:bg-accent hover:text-accent-foreground',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                showMenu && 'bg-accent',
              )}
              aria-label={`More options for ${template.name}`}
              aria-expanded={showMenu}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-full mt-1 w-36 rounded-md border border-border bg-popover shadow-lg z-20 animate-in fade-in-0 zoom-in-95 duration-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onEdit(template)
                    setShowMenu(false)
                  }}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2 text-sm text-left rounded-t-md',
                    'hover:bg-accent hover:text-accent-foreground',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onDeleteRequest(template)
                    setShowMenu(false)
                  }}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2 text-sm text-left rounded-b-md border-t border-border',
                    'text-destructive hover:bg-destructive/10',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            )}
          </div>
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

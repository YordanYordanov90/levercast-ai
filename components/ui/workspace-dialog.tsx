'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'

interface WorkspaceDialogProps {
  children: ReactNode
  onDismiss: () => void
  busy?: boolean
  drawer?: boolean
  destructive?: boolean
}

export function WorkspaceDialog({ children, onDismiss, busy, drawer, destructive }: WorkspaceDialogProps) {
  const opener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement
  }, [])

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="workspace-overlay fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          role={destructive ? 'alertdialog' : 'dialog'}
          aria-describedby={destructive ? 'delete-template-desc' : undefined}
          aria-busy={busy}
          onFocusCapture={(event) => {
            // Radix wraps focus without scrolling, including in short viewports.
            event.target.scrollIntoView?.({ block: 'nearest' })
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (document.activeElement === document.body) opener.current?.focus()
          }}
          className={
            drawer
              ? 'workspace-dialog fixed inset-y-0 left-0 z-50 flex w-[min(20rem,90%)] flex-col bg-sidebar text-sidebar-foreground shadow-xl'
              : `workspace-dialog fixed inset-0 z-50 m-auto h-fit max-h-[90%] w-[calc(100%-2rem)] scroll-py-3 overflow-y-auto rounded-lg border bg-card p-5 shadow-lg sm:p-6 ${destructive ? 'max-w-md' : 'max-w-lg'}`
          }
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export const WorkspaceDialogTitle = Dialog.Title

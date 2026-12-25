'use client'

import { useEffect } from 'react'
import { WorkspaceDialog, WorkspaceDialogTitle } from '@/components/ui/workspace-dialog'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NavList } from '@/components/nav/NavItem'
import { ProfileDropdown } from '@/components/nav/ProfileDropdown'

interface MobileNavDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function MobileNavDrawer({ open, onOpenChange }: MobileNavDrawerProps) {
  useEffect(() => {
    if (!open) return
    const desktop = window.matchMedia('(min-width: 48rem)')
    const close = () => {
      if (desktop.matches) onOpenChange(false)
    }
    desktop.addEventListener('change', close)
    return () => desktop.removeEventListener('change', close)
  }, [open, onOpenChange])

  if (!open) return null

  return (
    <WorkspaceDialog drawer onDismiss={() => onOpenChange(false)}>
      <div className="flex h-14 items-center justify-between gap-2 border-b border-sidebar-border px-4">
        <WorkspaceDialogTitle className="text-sm font-semibold">Levercast</WorkspaceDialogTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onOpenChange(false)}
          aria-label="Close navigation"
        >
          <X className="size-5" />
        </Button>
      </div>

      <div className="flex h-[calc(100dvh-3.5rem)] flex-col gap-4 overflow-auto p-4">
        <NavList collapsed={false} onNavigate={() => onOpenChange(false)} />

        <div className="mt-auto border-t border-sidebar-border pt-3">
          <ProfileDropdown collapsed={false} />
        </div>
      </div>
    </WorkspaceDialog>
  )
}

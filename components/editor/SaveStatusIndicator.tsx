'use client'

import { Check, Loader2, AlertCircle } from 'lucide-react'

export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error'

interface SaveStatusIndicatorProps {
  status: SaveStatus
  lastSaved?: Date
}

export function SaveStatusIndicator({ status, lastSaved }: SaveStatusIndicatorProps) {
  return (
    <div role="status" aria-atomic="true" className="save-status flex items-center gap-2 text-xs page-sm:text-sm page-xl:text-lg">
      {status === 'idle' && <span className="text-muted-foreground">New draft</span>}
      {status === 'unsaved' && (
        <span className="text-muted-foreground flex items-center gap-1">
          <AlertCircle className="size-3" />
          Unsaved<span className="hidden page-sm:inline"> changes</span>
        </span>
      )}
      {status === 'saving' && (
        <span className="text-muted-foreground flex items-center gap-1">
          <Loader2 className="size-3 animate-spin" />
          Saving...
        </span>
      )}
      {status === 'saved' && (
        <span
          title={lastSaved?.toLocaleTimeString()}
          className="text-muted-foreground flex items-center gap-1"
        >
          <Check className="size-3" />
          Saved
        </span>
      )}
      {status === 'error' && (
        <span className="text-destructive flex items-center gap-1">
          <AlertCircle className="size-3" />
          Save failed
        </span>
      )}
    </div>
  )
}

'use client'

import { PlatformIcon } from './PlatformIcon'

export type PlatformId = 'linkedin' | 'twitter'

interface PlatformToggleProps {
  id: PlatformId
  label: string
  selected: boolean
  onChange: (selected: boolean) => void
  connected?: boolean
  /** Shown when connected; for X-style handles use with usernamePrefix "@". */
  username?: string
  /** Prefix before username (default "@"; use "" for display names e.g. LinkedIn). */
  usernamePrefix?: string
}

export function PlatformToggle({
  id,
  label,
  selected,
  onChange,
  connected = true,
  username,
  usernamePrefix = '@',
}: PlatformToggleProps) {
  return (
    <label className="flex min-w-0 items-center gap-2 py-2 font-medium has-disabled:text-muted-foreground">
      <input
        type="checkbox"
        checked={selected}
        onChange={(event) => onChange(event.target.checked)}
        disabled={!connected}
        className="size-5 shrink-0 accent-primary"
      />
      <PlatformIcon platform={id} className="size-5 shrink-0" />
      <span className="min-w-0">
        {label}
        {connected && username && (
          <span className="block truncate text-xs text-muted-foreground">
            {usernamePrefix}
            {username}
          </span>
        )}
        {!connected && <span className="block text-xs">Not connected</span>}
      </span>
    </label>
  )
}

'use client'

import { UserButton, useUser } from '@clerk/nextjs'
import { CreditCard } from 'lucide-react'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

interface ProfileDropdownProps {
  collapsed?: boolean
}

export function ProfileDropdown({ collapsed = false }: ProfileDropdownProps) {
  const { user } = useUser()
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-3">
        <UserButton>
          <UserButton.MenuItems>
            <UserButton.Link label="Billing" href="/billing" labelIcon={<CreditCard className="w-4 h-4" />} />
          </UserButton.MenuItems>
        </UserButton>
        <ThemeToggle />
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <UserButton>
        <UserButton.MenuItems>
          <UserButton.Link label="Billing" href="/billing" labelIcon={<CreditCard className="w-4 h-4" />} />
        </UserButton.MenuItems>
      </UserButton>
      <span className="min-w-0 flex-1 truncate text-base font-medium">
        {user?.fullName ?? user?.username}
      </span>
      <ThemeToggle />
    </div>
  )
}

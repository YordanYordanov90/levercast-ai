'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { SignOutButton, UserButton, useUser } from '@clerk/nextjs'
import { CreditCard } from 'lucide-react'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

interface ProfileDropdownProps {
  collapsed?: boolean
  onNavigate?: () => void
}

export function ProfileDropdown({ collapsed = false, onNavigate }: ProfileDropdownProps) {
  const { user } = useUser()
  // The drawer already traps focus. Avoid nesting Clerk's portaled menu inside it.
  if (onNavigate) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Button asChild variant="ghost">
          <Link href="/user-profile" onClick={onNavigate}>Account</Link>
        </Button>
        <SignOutButton redirectUrl="/">
          <Button variant="ghost" type="button">Sign out</Button>
        </SignOutButton>
        <ThemeToggle />
      </div>
    )
  }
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
        {user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || 'Account'}
      </span>
      <ThemeToggle />
    </div>
  )
}

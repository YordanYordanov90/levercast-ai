'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Plus, Home, FileText, Settings, LayoutTemplate, CreditCard } from 'lucide-react'

const navItems = [
  { href: '/edit-post', label: 'New post', icon: Plus },
  { href: '/dashboard', label: 'Dashboard', icon: Home },
  { href: '/posts', label: 'Posts', icon: FileText },
  { href: '/templates', label: 'Templates', icon: LayoutTemplate },
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/billing', label: 'Billing', icon: CreditCard },
]

interface NavItemProps {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  collapsed: boolean
  onNavigate?: () => void
}

export function NavItem({ href, label, icon: Icon, collapsed, onNavigate }: NavItemProps) {
  const pathname = usePathname()
  const isActive = pathname === '/edit-post' ? href === '/posts' : pathname === href
  if ((pathname === '/dashboard' || pathname === '/posts') && href === '/edit-post' && !onNavigate) return null

  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-3 text-base text-foreground page-xl:text-lg transition-colors',
        'hover:bg-accent hover:text-accent-foreground',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        href === '/edit-post' && 'mb-4 justify-center border border-muted-foreground font-medium',
        href === '/settings' && 'mt-auto border-t rounded-t-none pt-5',
        collapsed && 'justify-center px-0',
        isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
      )}
      title={collapsed ? label : undefined}
      aria-current={isActive ? 'page' : undefined}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {!collapsed && <span>{label}</span>}
      {collapsed && <span className="sr-only">{label}</span>}
    </Link>
  )
}

interface NavListProps {
  collapsed: boolean
  onNavigate?: () => void
}

export function NavList({ collapsed, onNavigate }: NavListProps) {
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {navItems.map((item) => (
        <NavItem
          key={item.href}
          href={item.href}
          label={item.label}
          icon={item.icon}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  )
}

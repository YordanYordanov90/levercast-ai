'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react'
import { NavList } from './NavItem'
import { ProfileDropdown } from './ProfileDropdown'
import { Button } from '@/components/ui/button'

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-dvh overflow-y-auto flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-150',
        collapsed ? 'w-16' : 'w-52 page-lg:w-60 page-xl:w-[18cqw] page-xl:max-w-72',
      )}
    >
      <div className={cn('flex flex-1 flex-col gap-8 py-7', collapsed ? 'px-2' : 'px-4')}>
        <div className={cn('flex items-center gap-2', collapsed && 'justify-center')}>
          {!collapsed && (
            <div className="flex items-center gap-2 px-2 text-2xl page-xl:text-[clamp(1.625rem,2.1cqw,2rem)] tracking-tighter font-bold text-sidebar-foreground">
              <Zap className="size-7 fill-primary text-primary" aria-hidden="true" /> Levercast
            </div>
          )}
          {collapsed && (
            <span className="flex items-center gap-2 text-xl font-semibold text-sidebar-foreground">L</span>
          )}
        </div>

        <NavList collapsed={collapsed} />

        <div className="flex flex-col gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn('hidden page-md:flex w-full text-muted-foreground', collapsed && 'justify-center')}
          >
            {collapsed ? (
              <ChevronRight className="size-4" />
            ) : (
              <>
                <ChevronLeft className="size-4" />
                <span className="ml-2">Collapse</span>
              </>
            )}
          </Button>

          <div className={cn('pt-2 border-t border-sidebar-border', collapsed && 'flex justify-center')}>
            <ProfileDropdown collapsed={collapsed} />
          </div>
        </div>
      </div>
    </aside>
  )
}

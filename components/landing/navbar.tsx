'use client'

import Link from 'next/link'
import { ArrowRight, Zap } from 'lucide-react'
import { UserButton, useUser } from '@clerk/nextjs'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

export function Navbar() {
  const { isSignedIn } = useUser()
  return (
    <header className="top-0 [@media(min-height:32rem)]:sticky z-30 bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1536px] flex-wrap items-center justify-between gap-3 px-4 py-4 page-sm:px-8 page-lg:py-5">
        <Link href="/" className="flex items-center gap-1 text-2xl font-bold tracking-tighter page-lg:text-4xl">
          <Zap aria-hidden="true" className="size-7 fill-primary text-primary page-lg:size-9" />
          Levercast
        </Link>
        <nav className="contents page-sm:flex page-sm:items-center page-sm:gap-6 page-lg:gap-10 page-lg:text-xl">
          <div className="order-last flex w-full items-center gap-6 text-sm page-sm:order-none page-sm:w-auto page-sm:text-inherit page-lg:gap-10 page-lg:text-xl">
            <Link href="#product">Product</Link>
            <Link href="#pricing">Pricing</Link>
            {!isSignedIn && <Link href="/sign-in">Sign in</Link>}
            <ThemeToggle />
          </div>
          {isSignedIn ? (
            <div className="flex items-center gap-3">
              <Link href="/dashboard">Dashboard</Link>
              <UserButton />
            </div>
          ) : (
            <Link
              href="/sign-up"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 page-sm:px-5 page-sm:py-3 page-lg:text-xl"
            >
              Start writing <ArrowRight aria-hidden="true" className="size-5" />
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}

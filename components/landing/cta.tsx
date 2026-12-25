'use client'

import { useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export function CTA() {
  const { isSignedIn } = useUser()
  return (
    <section className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-16">
      <h2 className="text-4xl font-semibold">What’s your next idea?</h2>
      <Link
        href={isSignedIn ? '/edit-post' : '/sign-up'}
        className="inline-flex items-center gap-3 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Start writing <ArrowRight aria-hidden="true" />
      </Link>
    </section>
  )
}

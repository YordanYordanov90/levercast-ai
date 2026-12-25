'use client'

import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { ArrowRight } from 'lucide-react'
import { PlatformIcon } from '@/components/platform/PlatformIcon'

function Branches() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-sm page-md:max-w-none">
      <svg viewBox="0 0 600 340" fill="none" className="w-full">
        {[1, -1].map((direction) => (
          <g key={direction} transform={`translate(0 170) scale(1 ${direction})`}>
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                d={`M0 0 C230 0 ${270 + i * 18} ${-235 + i * 13} 522 -122`}
                stroke="currentColor"
                className={i < 2 ? 'text-primary' : 'text-muted-foreground'}
                strokeOpacity={i === 0 ? 1 : 0.78}
                strokeWidth={i === 0 ? 2 : 1.15}
              />
            ))}
          </g>
        ))}
      </svg>
      <PlatformIcon platform="linkedin" className="absolute right-0 top-[6%] w-[9%]" />
      <PlatformIcon platform="twitter" className="absolute right-0 bottom-[6%] w-[9%]" />
    </div>
  )
}

export function Hero() {
  const { isSignedIn } = useUser()
  return (
    <section className="mx-auto grid max-w-[1536px] items-center gap-8 px-5 pt-12 pb-10 page-md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] page-md:gap-4 page-md:py-[5cqw] page-lg:px-12 page-2xl:py-20">
      <div>
        <h1 className="text-[clamp(1.75rem,9.3cqw,4.5rem)] leading-[1.07] font-extrabold tracking-[-0.05em] page-md:text-[min(6.1cqw,5.875rem)]">
          One idea.
          <br />
          Two distinct posts<span className="text-primary">.</span>
        </h1>
        <p className="mt-6 max-w-[44ch] text-lg leading-snug text-muted-foreground page-md:text-[clamp(1rem,1.85cqw,1.75rem)]">
          Turn rough notes into LinkedIn and X posts. Edit every word before you publish.
        </p>
        <Link
          href={isSignedIn ? '/edit-post' : '/sign-up'}
          className="mt-9 inline-flex items-center gap-3 rounded-lg bg-primary px-6 py-3.5 text-lg font-semibold text-primary-foreground hover:bg-primary/90 page-xl:px-8 page-xl:py-4 page-xl:text-2xl"
        >
          Start writing <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      <Branches />
    </section>
  )
}

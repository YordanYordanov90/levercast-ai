import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function SettingsAccountSection() {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-7">
      <div>
        <h2 className="text-xl font-semibold">Account</h2>
        <p className="mt-1 text-sm text-muted-foreground">Personal information, security and sessions</p>
      </div>
      <Button variant="outline" asChild>
        <Link href="/user-profile">
          Manage account <ArrowUpRight aria-hidden="true" />
        </Link>
      </Button>
    </section>
  )
}

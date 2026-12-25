import { Check } from 'lucide-react'
import Link from 'next/link'
import { LANDING_PLANS } from '@/lib/billing/plans'
import { Button } from '@/components/ui/button'

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-32 border-y bg-card px-6 py-16">
      <div className="mx-auto max-w-6xl">
        <h2 className="mb-10 text-4xl font-semibold">Pricing</h2>
        <div className="grid gap-10 page-md:grid-cols-2 page-md:gap-16">
          {LANDING_PLANS.map((plan) => (
            <article key={plan.id} className="flex flex-col items-start gap-5">
              <h3 className="text-2xl font-semibold">{plan.displayName}</h3>
              <p className="text-muted-foreground">
                <strong className="mr-2 text-4xl font-semibold text-foreground">{plan.price}</strong>
                {plan.period}
              </p>
              <p>{plan.description}</p>
              <ul className="mb-3 flex-1 space-y-3">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-ember" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Button asChild variant={plan.highlight ? 'default' : 'outline'}>
                <Link href={plan.href}>{plan.cta}</Link>
              </Button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

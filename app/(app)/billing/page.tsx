import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { PricingTable } from '@clerk/nextjs'
import { Check } from 'lucide-react'
import { WorkspacePage } from '@/components/ui/WorkspacePage'
import { getMonthlyAiUsage, getUserSubscription } from '@/lib/billing/entitlements'
import { PLAN_COPY, FREE_TIER_MONTHLY_AI_LIMIT } from '@/lib/billing/plans'

export default async function BillingPage() {
  const user = await currentUser()
  if (!user) redirect('/sign-in')
  const subscription = await getUserSubscription(user.id)
  if (!subscription) {
    return (
      <WorkspacePage title="Billing">
        <p role="alert">Your plan is unavailable. Reload the page to try again.</p>
      </WorkspacePage>
    )
  }
  const plan = PLAN_COPY[subscription.tier]
  const pro = subscription.tier === 'pro'
  const used = await getMonthlyAiUsage(subscription.id)
  const remaining = Math.max(0, FREE_TIER_MONTHLY_AI_LIMIT - used)

  return (
    <WorkspacePage title="Billing">
      <div className="max-w-4xl divide-y">
        <section className="flex flex-wrap items-center justify-between gap-5 pb-8">
          <div>
            <h2 className="text-sm font-medium text-muted-foreground">Current plan</h2>
            <p className="mt-1 text-3xl font-semibold">{plan.displayName}</p>
            {subscription.subscriptionStatus && (
              <p className="mt-1 text-sm text-muted-foreground">
                Subscription status · {subscription.subscriptionStatus.replaceAll('_', ' ')}
              </p>
            )}
          </div>
          <a href="#subscription" className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted">
            {pro ? 'Manage subscription' : 'View plans'}
          </a>
        </section>

        <section className="py-8">
          <h2 className="text-xl font-semibold">AI generations</h2>
          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3 tabular-nums">
            <p>
              <strong className="text-3xl font-semibold">{used}</strong>
              <span className="text-muted-foreground">
                {' '}
                {pro ? 'this month' : `of ${FREE_TIER_MONTHLY_AI_LIMIT} used`}
              </span>
            </p>
            <span className="font-medium">{pro ? plan.aiUsageLabel : `${remaining} remaining`}</span>
          </div>
          {!pro && (
            <progress
              aria-label="Monthly AI generations used"
              value={Math.min(used, FREE_TIER_MONTHLY_AI_LIMIT)}
              max={FREE_TIER_MONTHLY_AI_LIMIT}
              className="mt-4 block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
            />
          )}
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Post and template generations count together. The monthly count resets on the first day of each
            month at 00:00 UTC.
          </p>
        </section>

        <section id="subscription" className="scroll-mt-16 space-y-5 py-8">
          <h2 className="text-xl font-semibold">{pro ? 'Manage subscription' : 'Plans and pricing'}</h2>
          {!pro && (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-ember">
                Compare plan features
              </summary>
              <div className="mt-5 grid gap-6 page-sm:grid-cols-2">
                {Object.values(PLAN_COPY).map((option) => (
                  <div key={option.id}>
                    <h3 className="mb-3 text-lg font-semibold">{option.displayName}</h3>
                    <ul className="space-y-2 text-sm text-muted-foreground">
                      {option.features.map((feature) => (
                        <li key={feature} className="flex gap-2">
                          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          )}
          <PricingTable
            appearance={{
              elements: {
                root: 'w-full',
                pricingTableCardTitle: { textTransform: 'capitalize' },
                pricingTableCard: {
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border)',
                  boxShadow: 'none',
                },
              },
            }}
          />
        </section>
      </div>
    </WorkspacePage>
  )
}

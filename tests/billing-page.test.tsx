import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import BillingPage from '@/app/(app)/billing/page'
import { FREE_TIER_MONTHLY_AI_LIMIT } from '@/lib/billing/plans'
import { getUserSubscription, getMonthlyAiUsage } from '@/lib/billing/entitlements'

vi.mock('@clerk/nextjs/server', () => ({ currentUser: async () => ({ id: 'clerk-user' }) }))
vi.mock('@clerk/nextjs', () => ({ PricingTable: () => null }))
vi.mock('@/lib/billing/entitlements', () => ({ getUserSubscription: vi.fn(), getMonthlyAiUsage: vi.fn() }))

it.each(['free', 'pro'] as const)(
  'shows recorded usage for %s without inventing allowance or trial information',
  async (tier) => {
    vi.mocked(getUserSubscription).mockResolvedValue({
      id: 'internal',
      tier,
      subscriptionStatus: tier === 'pro' ? 'trialing' : null,
      subscriptionPlanId: null,
    })
    vi.mocked(getMonthlyAiUsage).mockResolvedValue(7)
    const html = renderToStaticMarkup(await BillingPage())
    expect(getMonthlyAiUsage).toHaveBeenCalledWith('internal')
    expect(html).toContain('>7</strong>')
    expect(html).toContain('00:00 UTC')
    if (tier === 'pro') {
      expect(html).toContain('trialing')
      expect(html).toContain('Unlimited AI generations')
      expect(html).not.toContain('<progress')
    } else {
      expect(html).toContain(`max="${FREE_TIER_MONTHLY_AI_LIMIT}"`)
      expect(html).not.toContain('trialing')
    }
  },
)

it('directs visitors to the live Pro offer without hardcoding trial eligibility or duration', async () => {
  const { LANDING_PLANS } = await import('@/lib/billing/plans')
  const pro = LANDING_PLANS.find(plan => plan.id === 'pro')
  expect(pro?.href).toBe('/billing#subscription')
  expect(pro?.cta).not.toMatch(/free|trial|days/i)
})

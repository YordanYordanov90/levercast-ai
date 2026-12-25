import { expect, it, vi } from 'vitest'
import { oauthStartRedirect } from '@/lib/oauth/start'

const { user, check } = vi.hoisted(() => ({ user: vi.fn(), check: vi.fn() }))
vi.mock('@/lib/auth/api-user', () => ({ getDbUserOrNull: user }))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: check }))

it.each(['linkedin', 'twitter'] as const)('fails closed when %s connection checks are unavailable', async provider => {
  const request = new Request('https://example.com/api/auth/' + provider)
  user.mockResolvedValue(null)
  check.mockRejectedValueOnce(new Error('Unavailable'))
  const signedOut = await oauthStartRedirect(request, provider)
  expect(signedOut?.headers.get('location')).toBe('https://example.com/sign-in?error=oauth_unavailable')
  user.mockResolvedValue({ id: 'test' })
  check.mockResolvedValueOnce({ ok: false, status: 503, headers: {} })
  const failed = await oauthStartRedirect(request, provider)
  expect(failed?.headers.get('location')).toBe('https://example.com/settings?error=' + provider + '_unavailable')
  check.mockResolvedValueOnce({ ok: false, status: 429, headers: { 'Retry-After': '60' } })
  const limited = await oauthStartRedirect(request, provider)
  expect(limited?.headers.get('retry-after')).toBe('60')
  expect(limited?.headers.get('location')).toContain(provider + '_rate_limit')
  check.mockResolvedValueOnce({ ok: true })
  expect(await oauthStartRedirect(request, provider)).toBeNull()
})

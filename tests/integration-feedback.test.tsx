// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { LinkedInConnect } from '@/components/settings/LinkedInConnect'
import { TwitterConnect } from '@/components/settings/TwitterConnect'

const { params, replace } = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => params }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/actions/integrations', () => ({ disconnectIntegration: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it.each([
  ['linkedin', LinkedInConnect],
  ['twitter', TwitterConnect],
] as const)('handles %s denial without decoding or displaying provider text', (platform, Connect) => {
  params.set('error', platform + '_denied')
  params.set('detail', '100% untrusted provider content')
  render(<Connect status="error" />)
  expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/authorization was canceled or denied\.$/))
  expect(replace).toHaveBeenCalledWith('/settings', { scroll: false })
  expect(screen.getByRole('link', { name: 'Reconnect' }).getAttribute('href')).toBe('/api/auth/' + platform)
})

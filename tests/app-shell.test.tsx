// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { AppShell } from '@/components/nav/AppShell'

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))
vi.mock('@/components/nav/ProfileDropdown', () => ({ ProfileDropdown: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('closes the drawer only when the desktop navigation takes up space again', async () => {
  let resize!: (width: number) => void
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) {
      resize = (width) => callback([{ contentRect: { width } } as ResizeObserverEntry], this)
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  })

  const user = userEvent.setup()
  render(<AppShell>Dashboard content</AppShell>)
  await user.click(screen.getByRole('button', { name: 'Open navigation' }))
  act(() => resize(0))
  expect(screen.getByRole('dialog')).toBeTruthy()
  act(() => resize(208))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(disconnect).toHaveBeenCalled()
})

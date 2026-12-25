// @vitest-environment jsdom
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { PostsView } from '@/components/posts/PostsView'
import type { Post } from '@/types/post'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(cleanup)

const meta = { limit: 1, offset: 0, total: 2, hasMore: true }
const post: Post = {
  id: 'a',
  title: 'Recent',
  excerpt: 'Short note',
  content: 'Short note',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  status: 'published',
  platforms: [],
}

it('keeps the active filtered page on refresh and after a failed filter change', async () => {
  const user = userEvent.setup()
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.searchParams.get('status') !== 'draft')
      return Response.json({ error: 'Could not load' }, { status: 503 })
    const offset = Number(url.searchParams.get('offset'))
    return Response.json({
      data: [{ ...post, status: 'draft', title: 'Draft ' + offset }],
      meta: { ...meta, offset, hasMore: offset === 0 },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  const { rerender } = render(<PostsView initialPosts={[post]} initialMeta={meta} />)
  await user.click(screen.getByRole('button', { name: 'Drafts' }))
  await screen.findByText('Draft 0')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('Draft 1')
  rerender(<PostsView initialPosts={[post]} initialMeta={{ ...meta }} />)
  await user.click(screen.getByRole('button', { name: 'Pending' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Could not load'))
  expect(screen.getByText('Draft 1')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Drafts' }).getAttribute('aria-pressed')).toBe('true')
})

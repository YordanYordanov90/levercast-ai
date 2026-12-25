import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { posts, users } from '@/lib/db/schema'
import { createTestDb } from './helpers/db'

vi.mock('@/lib/db', async () => ({ db: await createTestDb() }))
vi.mock('@/lib/auth/ensure-user', () => ({ ensureUser: vi.fn() }))

it('resumes the two latest owned drafts even with six more recent publications', async () => {
  const { db } = await import('@/lib/db')
  const { ensureUser } = await import('@/lib/auth/ensure-user')
  const { default: Dashboard } = await import('@/app/(app)/dashboard/page')
  const [owner, other] = await db
    .insert(users)
    .values([
      { clerkId: 'owner', email: 'owner@example.com' },
      { clerkId: 'other', email: 'other@example.com' },
    ])
    .returning()
  vi.mocked(ensureUser).mockResolvedValue(owner)
  expect(renderToStaticMarkup(await Dashboard())).toContain('Start your first post')
  await db.insert(posts).values([
    ...Array.from({ length: 9 }, (_, i) => ({
      userId: owner.id,
      rawContent: 'Content',
      title: 'Post number ' + i,
      updatedAt: new Date(2026, 0, i + 1),
      status: i < 3 ? ('draft' as const) : ('published' as const),
    })),
    { userId: other.id, rawContent: 'Private draft', status: 'draft' },
  ])
  const html = renderToStaticMarkup(await Dashboard())
  expect(html).toContain('Post number 2')
  expect(html).toContain('Post number 1')
  expect(html.indexOf('Post number 2')).toBeLessThan(html.indexOf('Post number 1'))
  expect(html).not.toContain('Post number 0')
  expect(html).not.toContain('Private draft')
  expect(html).toContain('Post number 8')
  expect(html).toContain('9 posts')
})

import { desc, eq, sql } from 'drizzle-orm'

import { PostsView } from '@/components/posts/PostsView'
import { ensureUser } from '@/lib/auth/ensure-user'
import { db } from '@/lib/db'
import { posts } from '@/lib/db/schema'
import { rowsToEnrichedPosts } from '@/lib/mappers/post-enrichment'
import { MAX_LIST_LIMIT } from '@/lib/validations/post'

import type { ListMeta } from '@/lib/api/fetch-json'

export default async function PostsPage() {
  const user = await ensureUser()
  const whereClause = eq(posts.userId, user.id)
  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(posts)
    .where(whereClause)
  const total = countRow?.count ?? 0
  const rows = await db
    .select()
    .from(posts)
    .where(whereClause)
    .orderBy(desc(posts.updatedAt), desc(posts.id))
    .limit(MAX_LIST_LIMIT)

  const initialMeta: ListMeta = {
    limit: MAX_LIST_LIMIT,
    offset: 0,
    total,
    hasMore: rows.length < total,
  }

  return <PostsView initialPosts={await rowsToEnrichedPosts(user.id, rows)} initialMeta={initialMeta} />
}

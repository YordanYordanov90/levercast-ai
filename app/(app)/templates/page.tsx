import { desc, eq, isNull, or, sql } from 'drizzle-orm'

import { TemplatesView } from '@/components/templates/TemplatesView'
import { ensureUser } from '@/lib/auth/ensure-user'
import { db } from '@/lib/db'
import { templates } from '@/lib/db/schema'
import { rowToTemplate } from '@/lib/mappers/template-mapper'
import type { ListMeta } from '@/lib/api/fetch-json'
import { MAX_LIST_LIMIT } from '@/lib/validations/post'

export default async function TemplatesPage() {
  const user = await ensureUser()
  const whereClause = or(isNull(templates.userId), eq(templates.userId, user.id))
  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(templates)
    .where(whereClause)
  const total = countRow?.count ?? 0
  const rows = await db
    .select()
    .from(templates)
    .where(whereClause)
    .orderBy(desc(templates.createdAt), desc(templates.id))
    .limit(MAX_LIST_LIMIT)

  const initialMeta: ListMeta = {
    limit: MAX_LIST_LIMIT,
    offset: 0,
    total,
    hasMore: rows.length < total,
  }

  return (
    <TemplatesView initialTemplates={rows.map(rowToTemplate)} initialMeta={initialMeta} />
  )
}

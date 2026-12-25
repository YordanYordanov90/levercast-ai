import { eq } from "drizzle-orm";

import type { BillingSyncRow } from "@/lib/billing/clerk-billing-webhook";
import { logOperation } from "@/lib/observability/operation-log";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

/**
 * Project Clerk Billing webhook rows onto `users`.
 * Creates a placeholder row when billing events arrive before `user.created`.
 */
export async function applyBillingSync(row: BillingSyncRow): Promise<"updated" | "inserted" | "unchanged"> {
  const patch = {
    subscriptionStatus: row.subscriptionStatus,
    subscriptionPlanId: row.subscriptionPlanId,
    updatedAt: new Date(),
  };

  const updated = await db
    .update(users)
    .set(patch)
    .where(eq(users.clerkId, row.clerkUserId))
    .returning({ id: users.id });

  if (updated.length > 0) {
    return "updated";
  }

  await db
    .insert(users)
    .values({
      clerkId: row.clerkUserId,
      email: null,
      ...patch,
    })
    .onConflictDoUpdate({
      target: users.clerkId,
      set: patch,
    });

  logOperation({
    operation: "billing.sync",
    outcome: "ok",
    provider: "clerk",
    requestId: row.clerkUserId,
  });

  return "inserted";
}
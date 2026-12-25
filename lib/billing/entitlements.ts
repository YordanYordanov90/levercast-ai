import { auth } from "@clerk/nextjs/server";
import { and, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { aiUsage, users } from "@/lib/db/schema";

import { ENTITLEMENT_POLICY, FREE_TIER_MONTHLY_AI_LIMIT, type PlanTier } from "./plans";
import { proPlanKeysForHas, storedPlanIsPro } from "./plan-keys";

export type SubscriptionTier = PlanTier;

async function sessionHasProPlan(clerkId: string): Promise<boolean> {
  if (!ENTITLEMENT_POLICY.sessionProOverridesFreeCap) return false;
  const { userId, has, isAuthenticated } = await auth();
  if (!isAuthenticated || !userId || userId !== clerkId) return false;
  for (const plan of proPlanKeysForHas()) {
    try {
      if (has({ plan })) return true;
    } catch {
      /* try next candidate */
    }
  }
  return false;
}

function dbRowGrantsPro(
  subscriptionPlanId: string | null,
  subscriptionStatus: string | null,
): boolean {
  return storedPlanIsPro(subscriptionPlanId) && isSubscriptionActive(subscriptionStatus);
}

/**
 * Effective tier for gating: Pro when the Clerk session or stored subscription says Pro.
 * Session is checked first on authenticated requests so trials work before webhooks land.
 */
export async function resolveEffectiveTier(clerkId: string): Promise<{
  tier: SubscriptionTier;
  sessionPro: boolean;
  dbPro: boolean;
  subscriptionStatus: string | null;
  subscriptionPlanId: string | null;
  userId: string | null;
}> {
  const user = await db.query.users.findFirst({
    where: eq(users.clerkId, clerkId),
    columns: {
      id: true,
      subscriptionStatus: true,
      subscriptionPlanId: true,
    },
  });

  if (!user) {
    return {
      tier: "free",
      sessionPro: false,
      dbPro: false,
      subscriptionStatus: null,
      subscriptionPlanId: null,
      userId: null,
    };
  }

  const dbPro = dbRowGrantsPro(user.subscriptionPlanId, user.subscriptionStatus);
  const sessionPro = await sessionHasProPlan(clerkId);
  const tier: SubscriptionTier = sessionPro || dbPro ? "pro" : "free";

  return {
    tier,
    sessionPro,
    dbPro,
    subscriptionStatus: user.subscriptionStatus,
    subscriptionPlanId: user.subscriptionPlanId,
    userId: user.id,
  };
}

export async function getUserSubscription(clerkId: string) {
  const resolved = await resolveEffectiveTier(clerkId);
  if (!resolved.userId) return null;
  return {
    id: resolved.userId,
    subscriptionStatus: resolved.subscriptionStatus,
    subscriptionPlanId: resolved.subscriptionPlanId,
    tier: resolved.tier,
  };
}

export function isSubscriptionActive(status: string | null): boolean {
  return status === "active" || status === "trialing";
}

export async function getMonthlyAiUsage(userId: string): Promise<number> {
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfNextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.userId, userId),
        gte(aiUsage.createdAt, startOfMonth),
        lt(aiUsage.createdAt, startOfNextMonth),
      ),
    );

  return result[0]?.count ?? 0;
}

export async function canGenerateAiPost(clerkId: string): Promise<{
  allowed: boolean;
  tier: SubscriptionTier;
  usageCount: number;
  limit: number;
  remaining: number;
}> {
  const resolved = await resolveEffectiveTier(clerkId);

  if (!resolved.userId) {
    return {
      allowed: false,
      tier: "free",
      usageCount: 0,
      limit: 0,
      remaining: 0,
    };
  }

  if (resolved.tier === "pro") {
    return {
      allowed: true,
      tier: "pro",
      usageCount: 0,
      limit: Infinity,
      remaining: Infinity,
    };
  }

  const usageCount = await getMonthlyAiUsage(resolved.userId);
  const remaining = FREE_TIER_MONTHLY_AI_LIMIT - usageCount;

  return {
    allowed: remaining > 0,
    tier: "free",
    usageCount,
    limit: FREE_TIER_MONTHLY_AI_LIMIT,
    remaining,
  };
}

/** Publishing is not tier-gated; OAuth and author confirmation handle access. */
export function canPublishForTier(_tier: SubscriptionTier): boolean {
  return !ENTITLEMENT_POLICY.publishingRequiresPro;
}

/** Saved template CRUD is not tier-gated. */
export function canCreateSavedTemplate(_tier: SubscriptionTier): boolean {
  return true;
}

export async function trackAiUsage(userId: string, type: "post_generation" | "template_generation") {
  await db.insert(aiUsage).values({
    userId,
    type,
  });
}
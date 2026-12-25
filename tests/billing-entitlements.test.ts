import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { aiUsage, users } from "@/lib/db/schema";
import { FREE_TIER_MONTHLY_AI_LIMIT } from "@/lib/billing/plans";
import {
  canGenerateAiPost,
  resolveEffectiveTier,
} from "@/lib/billing/entitlements";

import { createTestDb, type TestDb } from "./helpers/db";

const authMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

const testState = vi.hoisted(() => ({
  db: null as TestDb | null,
}));

vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get(_target, prop) {
        const real = testState.db;
        if (!real) throw new Error("Test database is not ready");
        const value = Reflect.get(real, prop, real);
        return typeof value === "function" ? value.bind(real) : value;
      },
    },
  ),
}));

describe("billing entitlements", () => {
  beforeAll(async () => {
    testState.db = await createTestDb();
  });

  it("treats past_due stored Pro as Free when the session is not Pro", async () => {
    const db = testState.db!;
    const [user] = await db
      .insert(users)
      .values({
        clerkId: "user_past_due",
        email: "past@example.com",
        subscriptionStatus: "past_due",
        subscriptionPlanId: "pro_plan",
      })
      .returning();

    authMock.mockResolvedValue({
      userId: user.clerkId,
      isAuthenticated: true,
      has: () => false,
    });

    const resolved = await resolveEffectiveTier(user.clerkId);
    expect(resolved.tier).toBe("free");
    expect(resolved.dbPro).toBe(false);
  });

  it("grants Pro when the session carries a Pro plan claim before webhooks update the database", async () => {
    const db = testState.db!;
    const [user] = await db
      .insert(users)
      .values({
        clerkId: "user_session_pro",
        email: "trial@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();

    authMock.mockResolvedValue({
      userId: user.clerkId,
      isAuthenticated: true,
      has: ({ plan }: { plan: string }) => plan === "pro_plan",
    });

    const resolved = await resolveEffectiveTier(user.clerkId);
    expect(resolved.tier).toBe("pro");
    expect(resolved.sessionPro).toBe(true);
  });

  it("denies AI generation when the shared Free pool is exhausted", async () => {
    const db = testState.db!;
    const [user] = await db
      .insert(users)
      .values({
        clerkId: "user_capped",
        email: "cap@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();

    authMock.mockResolvedValue({ userId: user.clerkId, isAuthenticated: true, has: () => false });

    await db.insert(aiUsage).values(
      Array.from({ length: FREE_TIER_MONTHLY_AI_LIMIT }, () => ({
        userId: user.id,
        type: "post_generation" as const,
      })),
    );

    const permission = await canGenerateAiPost(user.clerkId);
    expect(permission.allowed).toBe(false);
    expect(permission.remaining).toBe(0);
    expect(permission.limit).toBe(FREE_TIER_MONTHLY_AI_LIMIT);
  });
});
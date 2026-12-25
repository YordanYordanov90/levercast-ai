import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  syncRowFromSubscriptionItemPayload,
} from "@/lib/billing/clerk-billing-webhook";
import { upsertClerkUserProfile } from "@/lib/db/clerk-user";
import { users } from "@/lib/db/schema";

import { createTestDb, type TestDb } from "./helpers/db";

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

const { applyBillingSync } = await import("@/lib/billing/apply-billing-sync");

function activeProItem(clerkUserId: string) {
  return {
    object: "commerce_subscription_item",
    status: "active",
    payer: { user_id: clerkUserId },
    plan: { slug: "pro", is_default: false },
    plan_id: "pro_plan",
  };
}

function canceledProItem(clerkUserId: string) {
  return {
    object: "commerce_subscription_item",
    status: "canceled",
    payer: { user_id: clerkUserId },
    plan: { slug: "pro", is_default: false },
    plan_id: "pro_plan",
  };
}

describe("billing webhook replay", () => {
  beforeAll(async () => {
    testState.db = await createTestDb();
  });

  it("creates a placeholder user when billing arrives before user.created", async () => {
    const db = testState.db!;
    const clerkId = "user_billing_first";

    const row = syncRowFromSubscriptionItemPayload(activeProItem(clerkId));
    expect(row).not.toBeNull();
    await applyBillingSync(row!);

    const [stored] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    expect(stored?.subscriptionPlanId).toBe("pro");
    expect(stored?.subscriptionStatus).toBe("active");
    expect(stored?.email).toBeNull();
  });

  it("keeps subscription fields when the profile upsert lands after billing", async () => {
    const db = testState.db!;
    const clerkId = "user_profile_after_billing";

    const billingRow = syncRowFromSubscriptionItemPayload(activeProItem(clerkId));
    await applyBillingSync(billingRow!);

    await upsertClerkUserProfile({
      clerkId,
      email: "replay@example.com",
      firstName: "Replay",
      lastName: "Tester",
      imageUrl: null,
    });

    const [stored] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    expect(stored?.email).toBe("replay@example.com");
    expect(stored?.subscriptionPlanId).toBe("pro");
    expect(stored?.subscriptionStatus).toBe("active");
  });

  it("applies a later cancellation after an active Pro item", async () => {
    const db = testState.db!;
    const clerkId = "user_cancel_replay";

    await applyBillingSync(syncRowFromSubscriptionItemPayload(activeProItem(clerkId))!);
    await applyBillingSync(syncRowFromSubscriptionItemPayload(canceledProItem(clerkId))!);

    const [stored] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    expect(stored?.subscriptionStatus).toBe("canceled");
    expect(stored?.subscriptionPlanId).toBeNull();
  });
});
import { randomUUID } from "crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { aiUsage, posts, templates, users } from "@/lib/db/schema";
import { FREE_TIER_MONTHLY_AI_LIMIT } from "@/lib/billing/plans";

import { createTestDb, type TestDb } from "./helpers/db";

const authMock = vi.hoisted(() => vi.fn());

const testState = vi.hoisted(() => ({
  db: null as TestDb | null,
  user: null as typeof users.$inferSelect | null,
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

vi.mock("@/lib/auth/api-user", () => ({
  getDbUserOrNull: async () => testState.user,
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, headers: {}, skipped: true }),
}));

vi.mock("ai", () => ({
  generateObject: vi.fn(async () => ({
    object: { linkedin: "Generated", twitter: "" },
  })),
}));

const { POST: generatePost } = await import("@/app/api/ai/generate-post/route");
const { POST: createTemplate } = await import("@/app/api/templates/route");
const { GET: readPost } = await import("@/app/api/posts/[id]/route");

function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("billing API policy", () => {
  let legacyPostId: string;

  beforeAll(async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    testState.db = await createTestDb();
    const db = testState.db;

    const [user] = await db
      .insert(users)
      .values({
        clerkId: "user_free_policy",
        email: "free@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();
    testState.user = user;

    authMock.mockResolvedValue({ userId: user.clerkId, isAuthenticated: true, has: () => false });

    await db.insert(aiUsage).values(
      Array.from({ length: FREE_TIER_MONTHLY_AI_LIMIT }, () => ({
        userId: user.id,
        type: "post_generation" as const,
      })),
    );

    const [post] = await db
      .insert(posts)
      .values({
        userId: user.id,
        title: "Keeps readable",
        rawContent: "Body",
        status: "draft",
      })
      .returning();
    legacyPostId = post.id;
  });

  it("blocks AI generation when the Free pool is empty", async () => {
    const res = await generatePost(
      jsonRequest("http://localhost/api/ai/generate-post", "POST", {
        rawContent: "Draft",
        platforms: ["linkedin"],
      }),
    );
    expect(res.status).toBe(403);
  });

  it("still allows saved template creation on Free", async () => {
    const res = await createTemplate(
      jsonRequest("http://localhost/api/templates", "POST", {
        name: "Manual",
        prompt: "Write about {{topic}}",
      }),
    );
    expect(res.status).toBe(201);
    const count = await testState.db!
      .select()
      .from(templates)
      .where(eq(templates.userId, testState.user!.id));
    expect(count.length).toBeGreaterThanOrEqual(1);
  });

  it("still allows reading existing posts on Free", async () => {
    const res = await readPost(new Request(`http://localhost/api/posts/${legacyPostId}`), {
      params: Promise.resolve({ id: legacyPostId }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.title).toBe("Keeps readable");
  });
});
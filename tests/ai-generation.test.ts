import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { aiUsage, users } from "@/lib/db/schema";

import { createTestDb, type TestDb } from "./helpers/db";

const aiProviders = vi.hoisted(() => ({
  generateObject: vi.fn(),
}));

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

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, headers: {}, skipped: true }),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({
    userId: null,
    isAuthenticated: false,
    has: () => false,
  }),
}));

vi.mock("ai", () => ({
  generateObject: aiProviders.generateObject,
}));

const { POST: generatePost } = await import("@/app/api/ai/generate-post/route");
const { POST: generateTemplate } = await import("@/app/api/ai/generate-template/route");

function jsonRequest(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("AI generation routes", () => {
  let owner: typeof users.$inferSelect;

  beforeEach(() => {
    aiProviders.generateObject.mockReset();
  });

  beforeAll(async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key-not-used");
    testState.db = await createTestDb();
    const db = testState.db;

    [owner] = await db
      .insert(users)
      .values({
        clerkId: "user_ai_owner",
        email: "ai@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();
    testState.user = owner;
  });

  it("generates platform post copy without calling OpenAI over the network", async () => {
    aiProviders.generateObject.mockResolvedValueOnce({
      object: { linkedin: "Formatted for LinkedIn", twitter: "" },
    });

    const res = await generatePost(
      jsonRequest("http://localhost/api/ai/generate-post", {
        rawContent: "Draft body",
        platforms: ["linkedin"],
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { linkedin?: string } };
    expect(body.data.linkedin).toBe("Formatted for LinkedIn");
    expect(aiProviders.generateObject).toHaveBeenCalledTimes(1);

    const usage = await testState.db!
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.userId, owner.id));
    expect(usage).toHaveLength(1);
    expect(usage[0]?.type).toBe("post_generation");
  });

  it("generates a reusable template suggestion without calling OpenAI over the network", async () => {
    aiProviders.generateObject.mockResolvedValueOnce({
      object: {
        name: "Launch recap",
        description: "Short launch posts",
        category: "Product",
        prompt: "Write a launch post about {{product}}.",
      },
    });

    const res = await generateTemplate(
      jsonRequest("http://localhost/api/ai/generate-template", {
        description: "Template for product launches",
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { name: string; prompt: string } };
    expect(body.data.name).toBe("Launch recap");
    expect(body.data.prompt).toContain("{{product}}");
    expect(aiProviders.generateObject).toHaveBeenCalledTimes(1);

    const usage = await testState.db!
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.userId, owner.id));
    expect(usage.filter((row) => row.type === "template_generation")).toHaveLength(1);
  });
});
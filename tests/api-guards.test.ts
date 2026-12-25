import { randomUUID } from "crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { aiUsage, posts, templates, users } from "@/lib/db/schema";
import { NEW_PROMPT_MAX } from "@/lib/platforms/text-limits";

import { setAfterPatchRowLoadGate } from "@/lib/posts/post-write-coordination";

import { createTestDb, type TestDb } from "./helpers/db";

const providers = vi.hoisted(() => ({
  linkedinShare: vi.fn(async () => ({ urn: "urn:li:share:test" })),
  tweet: vi.fn(async () => ({ id: "tweet-1" })),
  linkedinToken: vi.fn(async () => ({ accessToken: "li-token", personId: "person" })),
  twitterToken: vi.fn(async () => ({ accessToken: "tw-token", userId: "tw-user" })),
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

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({
    userId: null,
    isAuthenticated: false,
    has: () => false,
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, headers: {}, skipped: true }),
}));

vi.mock("@/lib/r2/delete-object", () => ({
  deleteR2ObjectByPublicUrlIfOwned: async () => undefined,
}));

vi.mock("@clerk/nextjs/webhooks", () => ({
  verifyWebhook: async () => {
    throw new Error("invalid signature");
  },
}));

vi.mock("@/lib/linkedin/access-token", () => {
  class LinkedInAuthError extends Error {
    readonly code: string;
    constructor(code: string, message: string) {
      super(message);
      this.name = "LinkedInAuthError";
      this.code = code;
    }
  }
  return {
    LinkedInAuthError,
    getLinkedInAccessTokenForUser: providers.linkedinToken,
  };
});

vi.mock("@/lib/twitter/access-token", () => {
  class TwitterAuthError extends Error {
    readonly code: string;
    constructor(code: string, message: string) {
      super(message);
      this.name = "TwitterAuthError";
      this.code = code;
    }
  }
  return {
    TwitterAuthError,
    getTwitterAccessTokenForUser: providers.twitterToken,
  };
});

vi.mock("@/lib/linkedin/ugc-post", () => ({
  publishMemberFeedShare: providers.linkedinShare,
  LINKEDIN_SHARE_TEXT_MAX: 3000,
}));

vi.mock("@/lib/twitter/tweet", () => ({
  postTweet: providers.tweet,
}));

const { GET: listPosts, POST: createPost } = await import("@/app/api/posts/route");
const { GET: readPost, PATCH: patchPost } = await import("@/app/api/posts/[id]/route");
const { POST: publishPost } = await import("@/app/api/posts/[id]/publish/route");
const { GET: listTemplates, POST: createTemplate } = await import("@/app/api/templates/route");
const { GET: readTemplate, PATCH: patchTemplate } = await import("@/app/api/templates/[id]/route");
const { POST: clerkWebhook } = await import("@/app/api/webhooks/clerk/route");

function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function publishRequest(
  postId: string,
  body: Record<string, unknown> & { publicationRequestId?: string },
) {
  return jsonRequest(`http://localhost/api/posts/${postId}/publish`, "POST", {
    publicationRequestId: body.publicationRequestId ?? randomUUID(),
    ...body,
  });
}

describe("api guards", () => {
  let ownerA: typeof users.$inferSelect;
  let ownerB: typeof users.$inferSelect;
  let legacyPostId: string;
  let sharedTemplateId: string;

  beforeAll(async () => {
    testState.db = await createTestDb();
    const db = testState.db;

    [ownerA] = await db
      .insert(users)
      .values({
        clerkId: "user_owner_a",
        email: "a@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();
    [ownerB] = await db
      .insert(users)
      .values({
        clerkId: "user_owner_b",
        email: "b@example.com",
        subscriptionStatus: "active",
        subscriptionPlanId: "free_user",
      })
      .returning();

    await db.insert(aiUsage).values(
      Array.from({ length: 9 }, () => ({
        userId: ownerA.id,
        type: "post_generation" as const,
      })),
    );

    const [shared] = await db
      .insert(templates)
      .values({ userId: null, name: "Shared", prompt: "Do not edit this system template." })
      .returning();
    sharedTemplateId = shared.id;

    const [legacy] = await db
      .insert(posts)
      .values({
        userId: ownerA.id,
        title: "Legacy",
        rawContent: "Already sent",
        status: "published",
        formattedContent: {
          linkedin: "Already sent",
          _publish: {
            linkedin: { urn: "urn:li:share:legacy", publishedAt: "2020-01-01T00:00:00.000Z" },
          },
        },
      })
      .returning();
    legacyPostId = legacy.id;
  });

  it("seeds a free account with one generation left and a published legacy post", async () => {
    const db = testState.db!;
    const usage = await db.select().from(aiUsage).where(eq(aiUsage.userId, ownerA.id));
    expect(usage).toHaveLength(9);
    const [post] = await db.select().from(posts).where(eq(posts.id, legacyPostId));
    expect(post.status).toBe("published");
  });

  it("rejects cross-account reads and writes", async () => {
    testState.user = ownerB;
    const read = await readPost(new Request("http://localhost/api/posts/" + legacyPostId), {
      params: Promise.resolve({ id: legacyPostId }),
    });
    expect(read.status).toBe(404);

    const write = await patchPost(
      jsonRequest("http://localhost/api/posts/" + legacyPostId, "PATCH", {
        title: "Stolen",
        rawContent: "Stolen",
      }),
      { params: Promise.resolve({ id: legacyPostId }) },
    );
    expect(write.status).toBe(404);

    const [post] = await testState.db!.select().from(posts).where(eq(posts.id, legacyPostId));
    expect(post.title).toBe("Legacy");
    expect(post.rawContent).toBe("Already sent");
  });

  it("keeps shared templates read-only", async () => {
    testState.user = ownerA;
    const write = await patchTemplate(
      jsonRequest("http://localhost/api/templates/" + sharedTemplateId, "PATCH", {
        name: "Hijacked",
      }),
      { params: Promise.resolve({ id: sharedTemplateId }) },
    );
    expect(write.status).toBe(404);
    const [row] = await testState.db!.select().from(templates).where(eq(templates.id, sharedTemplateId));
    expect(row.name).toBe("Shared");
    expect(row.userId).toBeNull();
  });

  it("does not write when the Clerk webhook signature is invalid", async () => {
    const before = await testState.db!.select().from(users);
    const { NextRequest } = await import("next/server");
    const response = await clerkWebhook(
      new NextRequest("http://localhost/api/webhooks/clerk", {
        method: "POST",
        body: JSON.stringify({ type: "user.deleted", data: { id: ownerA.clerkId } }),
      }),
    );
    expect(response.status).toBe(400);
    const after = await testState.db!.select().from(users);
    expect(after).toHaveLength(before.length);
    expect(after.map((user) => user.clerkId).sort()).toEqual(before.map((user) => user.clerkId).sort());
  });

  it("ignores client attempts to publish or clear delivery receipts", async () => {
    testState.user = ownerA;
    const response = await patchPost(
      jsonRequest("http://localhost/api/posts/" + legacyPostId, "PATCH", {
        title: "Edited",
        rawContent: "Edited body",
        status: "draft",
        formattedContent: { twitter: "Short update" },
      }),
      { params: Promise.resolve({ id: legacyPostId }) },
    );
    expect(response.status).toBe(200);
    const [post] = await testState.db!.select().from(posts).where(eq(posts.id, legacyPostId));
    expect(post.status).toBe("published");
    expect(post.formattedContent).toMatchObject({
      twitter: "Short update",
      _publish: { linkedin: { urn: "urn:li:share:legacy" } },
    });
    expect(post.formattedContent).not.toHaveProperty("linkedin");
  });

  it("stores new posts as drafts even if the body claims published", async () => {
    testState.user = ownerA;
    const response = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Claim",
        rawContent: "Not sent",
        status: "published",
      }),
    );
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data.status).toBe("draft");
  });

  it("keeps concurrent updates as complete rows", async () => {
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Race",
        rawContent: "Race",
      }),
    );
    const createdBody = await created.json();
    const id = createdBody.data.id as string;
    await Promise.all([
      patchPost(
        jsonRequest("http://localhost/api/posts/" + id, "PATCH", {
          title: "one",
          rawContent: "one",
        }),
        { params: Promise.resolve({ id }) },
      ),
      patchPost(
        jsonRequest("http://localhost/api/posts/" + id, "PATCH", {
          title: "two",
          rawContent: "two",
        }),
        { params: Promise.resolve({ id }) },
      ),
    ]);
    const [post] = await testState.db!.select().from(posts).where(eq(posts.id, id));
    expect(["one", "two"]).toContain(post.title);
    expect(post.rawContent).toBe(post.title);
  });

  it("pages past 100 posts and applies status before pagination", async () => {
    testState.user = ownerB;
    const stamp = new Date("2024-06-01T00:00:00.000Z");
    await testState.db!.insert(posts).values(
      Array.from({ length: 101 }, (_, index) => ({
        userId: ownerB.id,
        title: `Draft ${index}`,
        rawContent: `Draft ${index}`,
        status: "draft" as const,
        updatedAt: stamp,
      })),
    );
    await testState.db!.insert(posts).values({
      userId: ownerB.id,
      title: "Older published",
      rawContent: "Older published",
      status: "published",
      updatedAt: new Date("2020-01-01T00:00:00.000Z"),
    });

    const first = await listPosts(new Request("http://localhost/api/posts?limit=100&offset=0"));
    const firstBody = await first.json();
    expect(firstBody.data).toHaveLength(100);
    expect(firstBody.meta.total).toBe(102);
    expect(firstBody.meta.hasMore).toBe(true);

    const second = await listPosts(new Request("http://localhost/api/posts?limit=100&offset=100"));
    const secondBody = await second.json();
    expect(secondBody.data.length).toBeGreaterThan(0);
    const seen = new Set(
      [...firstBody.data, ...secondBody.data].map((post: { id: string }) => post.id),
    );
    expect(seen.size).toBe(firstBody.data.length + secondBody.data.length);

    const tied = firstBody.data.filter(
      (post: { updatedAt: string }) => post.updatedAt.startsWith("2024-06-01"),
    );
    const tiedIds = tied.map((post: { id: string }) => post.id);
    const sorted = [...tiedIds].sort().reverse();
    expect(tiedIds).toEqual(sorted);

    const published = await listPosts(
      new Request("http://localhost/api/posts?status=published&limit=100&offset=0"),
    );
    const publishedBody = await published.json();
    expect(publishedBody.data.map((post: { title: string }) => post.title)).toContain("Older published");
  });

  it("rejects an empty or oversized selected destination before any provider call", async () => {
    providers.linkedinShare.mockClear();
    providers.tweet.mockClear();
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Send",
        rawContent: " ",
      }),
    );
    const id = (await created.json()).data.id as string;

    const empty = await publishPost(publishRequest(id, {
      title: "Send",
      rawContent: " ",
      formattedContent: { linkedin: " " },
      publishTo: ["linkedin"],
    }), { params: Promise.resolve({ id }) });
    expect(empty.status).toBe(400);

    const oversized = await publishPost(publishRequest(id, {
      title: "Send",
      rawContent: "ok",
      formattedContent: { twitter: "x".repeat(281) },
      publishTo: ["twitter"],
    }), { params: Promise.resolve({ id }) });
    expect(oversized.status).toBe(400);
    expect(providers.linkedinShare).not.toHaveBeenCalled();
    expect(providers.tweet).not.toHaveBeenCalled();
  });

  it("keeps publish receipts when PATCH finishes after publish interleaves past the first read", async () => {
    providers.linkedinShare.mockClear();
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Race",
        rawContent: "Before publish",
        formattedContent: { linkedin: "Before publish" },
      }),
    );
    const id = (await created.json()).data.id as string;

    let releasePatchLoad: (() => void) | undefined;
    const patchLoadGate = new Promise<void>((resolve) => {
      releasePatchLoad = resolve;
    });
    setAfterPatchRowLoadGate(async () => {
      await patchLoadGate;
    });

    try {
      const publishPromise = publishPost(publishRequest(id, {
        title: "Race",
        rawContent: "Before publish",
        formattedContent: { linkedin: "Before publish" },
        publishTo: ["linkedin"],
      }), { params: Promise.resolve({ id }) });

      const patchPromise = patchPost(
        jsonRequest("http://localhost/api/posts/" + id, "PATCH", {
          title: "After publish",
          rawContent: "Newer body",
          formattedContent: { linkedin: "Newer body" },
        }),
        { params: Promise.resolve({ id }) },
      );

      await publishPromise;
      releasePatchLoad?.();
      await patchPromise;

      const [post] = await testState.db!.select().from(posts).where(eq(posts.id, id));
      expect(post.rawContent).toBe("Newer body");
      expect(post.formattedContent).toMatchObject({
        linkedin: "Newer body",
        _publish: { linkedin: { urn: "urn:li:share:test" } },
      });
    } finally {
      setAfterPatchRowLoadGate(undefined);
    }
  });

  it("keeps newer draft fields when publish completes after a PATCH during a held provider response", async () => {
    providers.linkedinShare.mockClear();
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Hold",
        rawContent: "Version one",
        formattedContent: { linkedin: "Version one" },
      }),
    );
    const id = (await created.json()).data.id as string;

    let releaseShare: (() => void) | undefined;
    const shareGate = new Promise<void>((resolve) => {
      releaseShare = resolve;
    });
    providers.linkedinShare.mockImplementationOnce(async () => {
      await shareGate;
      return { urn: "urn:li:share:held" };
    });

    const publishPromise = publishPost(publishRequest(id, {
      title: "Hold",
      rawContent: "Version one",
      formattedContent: { linkedin: "Version one" },
      publishTo: ["linkedin"],
    }), { params: Promise.resolve({ id }) });

    await patchPost(
      jsonRequest("http://localhost/api/posts/" + id, "PATCH", {
        title: "Hold",
        rawContent: "Version two",
        formattedContent: { linkedin: "Version two" },
      }),
      { params: Promise.resolve({ id }) },
    );

    releaseShare?.();
    await publishPromise;

    const [post] = await testState.db!.select().from(posts).where(eq(posts.id, id));
    expect(post.rawContent).toBe("Version two");
    expect(post.formattedContent).toMatchObject({
      linkedin: "Version two",
      _publish: { linkedin: { urn: "urn:li:share:held" } },
    });
    expect(providers.linkedinShare).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Version one" }),
    );
  });

  it("returns before any provider call when the second connected account is expired", async () => {
    providers.linkedinShare.mockClear();
    providers.tweet.mockClear();
    providers.twitterToken.mockImplementationOnce(async () => {
      const { TwitterAuthError } = await import("@/lib/twitter/access-token");
      throw new TwitterAuthError("expired", "Reconnect X to publish.");
    });
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Both",
        rawContent: "Hello",
        formattedContent: { linkedin: "Hello", twitter: "Hello" },
      }),
    );
    const id = (await created.json()).data.id as string;

    const response = await publishPost(publishRequest(id, {
      title: "Both",
      rawContent: "Hello",
      formattedContent: { linkedin: "Hello", twitter: "Hello" },
      publishTo: ["linkedin", "twitter"],
    }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(409);
    expect(providers.linkedinShare).not.toHaveBeenCalled();
    expect(providers.tweet).not.toHaveBeenCalled();
  });

  it("does not let an oversized unselected X draft block LinkedIn", async () => {
    providers.linkedinShare.mockClear();
    providers.tweet.mockClear();
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "LinkedIn only",
        rawContent: "Hello LinkedIn",
        formattedContent: { twitter: "x".repeat(281) },
      }),
    );
    const id = (await created.json()).data.id as string;
    const response = await publishPost(publishRequest(id, {
      title: "LinkedIn only",
      rawContent: "Hello LinkedIn",
      formattedContent: {
        linkedin: "Hello LinkedIn",
        twitter: "x".repeat(281),
      },
      publishTo: ["linkedin"],
    }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(200);
    expect(providers.linkedinShare).toHaveBeenCalledTimes(1);
    expect(providers.tweet).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent publish attempts for the same confirmation", async () => {
    providers.linkedinShare.mockClear();
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Dedup",
        rawContent: "Once",
        formattedContent: { linkedin: "Once" },
      }),
    );
    const id = (await created.json()).data.id as string;
    const publicationRequestId = randomUUID();
    const body = {
      publicationRequestId,
      title: "Dedup",
      rawContent: "Once",
      formattedContent: { linkedin: "Once" },
      publishTo: ["linkedin"] as const,
    };

    providers.linkedinShare.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ urn: "urn:li:share:dedup" }), 30);
        }),
    );

    await Promise.all([
      publishPost(publishRequest(id, body), { params: Promise.resolve({ id }) }),
      publishPost(publishRequest(id, body), { params: Promise.resolve({ id }) }),
    ]);

    expect(providers.linkedinShare).toHaveBeenCalledTimes(1);
    providers.linkedinShare.mockImplementation(async () => ({ urn: "urn:li:share:test" }));
  });

  it("keeps LinkedIn delivery when X fails and retries only the failed destination", async () => {
    providers.linkedinShare.mockClear();
    providers.tweet.mockClear();
    providers.tweet.mockImplementationOnce(async () => {
      throw new Error("x down");
    });
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Partial",
        rawContent: "Partial",
        formattedContent: { linkedin: "Partial", twitter: "Partial" },
      }),
    );
    const id = (await created.json()).data.id as string;
    const publicationRequestId = randomUUID();
    const body = {
      publicationRequestId,
      title: "Partial",
      rawContent: "Partial",
      formattedContent: { linkedin: "Partial", twitter: "Partial" },
      publishTo: ["linkedin", "twitter"],
    };

    const first = await publishPost(publishRequest(id, body), { params: Promise.resolve({ id }) });
    expect(first.status).toBe(200);
    expect(providers.linkedinShare).toHaveBeenCalledTimes(1);
    expect(providers.tweet).toHaveBeenCalledTimes(1);

    providers.tweet.mockImplementationOnce(async () => ({ id: "tweet-2" }));
    const second = await publishPost(publishRequest(id, body), { params: Promise.resolve({ id }) });
    expect(second.status).toBe(200);
    expect(providers.linkedinShare).toHaveBeenCalledTimes(1);
    expect(providers.tweet).toHaveBeenCalledTimes(2);
  });

  it("returns publishResults metadata when every destination fails", async () => {
    providers.linkedinShare.mockClear();
    providers.linkedinShare.mockImplementationOnce(async () => {
      throw new Error("provider down");
    });
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "All fail",
        rawContent: "All fail",
        formattedContent: { linkedin: "All fail" },
      }),
    );
    const id = (await created.json()).data.id as string;
    const publicationRequestId = randomUUID();
    const response = await publishPost(
      publishRequest(id, {
        publicationRequestId,
        title: "All fail",
        rawContent: "All fail",
        formattedContent: { linkedin: "All fail" },
        publishTo: ["linkedin"],
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.publishResults?.linkedin?.ok).toBe(false);
    expect(body.publicationRequestId).toBe(publicationRequestId);
    expect(body.data?.publication?.destinations?.[0]?.outcome).toBe("failed");
    providers.linkedinShare.mockImplementation(async () => ({ urn: "urn:li:share:test" }));
  });

  it("exposes durable delivery on GET after a partial publish", async () => {
    providers.tweet.mockClear();
    providers.tweet.mockImplementationOnce(async () => {
      throw new Error("x down");
    });
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Partial read",
        rawContent: "Partial read",
        formattedContent: { linkedin: "Partial read", twitter: "Partial read" },
      }),
    );
    const id = (await created.json()).data.id as string;
    const publicationRequestId = randomUUID();
    await publishPost(
      publishRequest(id, {
        publicationRequestId,
        title: "Partial read",
        rawContent: "Partial read",
        formattedContent: { linkedin: "Partial read", twitter: "Partial read" },
        publishTo: ["linkedin", "twitter"],
      }),
      { params: Promise.resolve({ id }) },
    );
    const read = await readPost(new Request(`http://localhost/api/posts/${id}`), {
      params: Promise.resolve({ id }),
    });
    const body = await read.json();
    const linkedin = body.data.publication?.destinations?.find(
      (d: { platform: string }) => d.platform === "linkedin",
    );
    const twitter = body.data.publication?.destinations?.find(
      (d: { platform: string }) => d.platform === "twitter",
    );
    expect(linkedin?.outcome).toBe("confirmed");
    expect(twitter?.outcome).toBe("failed");
    expect(body.data.publication?.retryFailedEligible).toBe(true);
    expect(body.data.publication?.publicationRequestId).toBe(publicationRequestId);
    providers.tweet.mockImplementation(async () => ({ id: "tweet-1" }));
  });

  it("rejects reusing a publication request after the draft changes", async () => {
    testState.user = ownerA;
    const created = await createPost(
      jsonRequest("http://localhost/api/posts", "POST", {
        title: "Finger",
        rawContent: "Original",
        formattedContent: { linkedin: "Original" },
      }),
    );
    const id = (await created.json()).data.id as string;
    const publicationRequestId = randomUUID();
    const firstBody = {
      publicationRequestId,
      title: "Finger",
      rawContent: "Original",
      formattedContent: { linkedin: "Original" },
      publishTo: ["linkedin"],
    };
    const ok = await publishPost(publishRequest(id, firstBody), { params: Promise.resolve({ id }) });
    expect(ok.status).toBe(200);

    const conflict = await publishPost(
      publishRequest(id, { ...firstBody, rawContent: "Edited after confirm" }),
      { params: Promise.resolve({ id }) },
    );
    expect(conflict.status).toBe(409);
  });

  it("round-trips the prompt cap and keeps a legacy long prompt readable", async () => {
    testState.user = ownerA;
    const accepted = "p".repeat(NEW_PROMPT_MAX);
    const created = await createTemplate(
      jsonRequest("http://localhost/api/templates", "POST", {
        name: "Cap",
        prompt: accepted,
      }),
    );
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    const read = await readTemplate(new Request("http://localhost/api/templates/" + createdBody.data.id), {
      params: Promise.resolve({ id: createdBody.data.id }),
    });
    expect((await read.json()).data.content).toBe(accepted);

    for (const length of [3001, 3500]) {
      const rejected = await createTemplate(
        jsonRequest("http://localhost/api/templates", "POST", {
          name: "Too long",
          prompt: "p".repeat(length),
        }),
      );
      expect(rejected.status).toBe(400);
      const rejectedBody = await rejected.json();
      expect(rejectedBody.error).toContain(String(NEW_PROMPT_MAX));
    }

    const [legacy] = await testState.db!
      .insert(templates)
      .values({
        userId: ownerA.id,
        name: "Legacy prompt",
        prompt: "L".repeat(50_000),
      })
      .returning();
    const legacyRead = await readTemplate(new Request("http://localhost/api/templates/" + legacy.id), {
      params: Promise.resolve({ id: legacy.id }),
    });
    expect((await legacyRead.json()).data.content).toHaveLength(50_000);

    const renamed = await patchTemplate(
      jsonRequest("http://localhost/api/templates/" + legacy.id, "PATCH", { name: "Legacy renamed" }),
      { params: Promise.resolve({ id: legacy.id }) },
    );
    expect(renamed.status).toBe(200);
    const stillLong = await testState.db!.select().from(templates).where(eq(templates.id, legacy.id));
    expect(stillLong[0].prompt).toHaveLength(50_000);

    const tightened = await patchTemplate(
      jsonRequest("http://localhost/api/templates/" + legacy.id, "PATCH", {
        prompt: "p".repeat(3500),
      }),
      { params: Promise.resolve({ id: legacy.id }) },
    );
    expect(tightened.status).toBe(400);
  });

  it("orders templates with an id tie-breaker and exposes the next page", async () => {
    testState.user = ownerB;
    const stamp = new Date("2024-01-01T00:00:00.000Z");
    await testState.db!.insert(templates).values(
      Array.from({ length: 101 }, (_, index) => ({
        userId: ownerB.id,
        name: `Template ${index}`,
        prompt: `Prompt ${index}`,
        createdAt: stamp,
      })),
    );
    const first = await listTemplates(new Request("http://localhost/api/templates?limit=100&offset=0"));
    const firstBody = await first.json();
    expect(firstBody.meta.hasMore).toBe(true);
    const second = await listTemplates(new Request("http://localhost/api/templates?limit=100&offset=100"));
    const secondBody = await second.json();
    expect(secondBody.data.length).toBeGreaterThan(0);
    const ids = [...firstBody.data, ...secondBody.data]
      .filter((template: { name: string }) => template.name.startsWith("Template "))
      .map((template: { id: string }) => template.id);
    expect(ids).toEqual([...ids].sort().reverse());
  });
});

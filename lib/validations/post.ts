import { z } from "zod";

import { LINKEDIN_TEXT_MAX, TWITTER_TEXT_MAX } from "@/lib/platforms/text-limits";

export const postStatusSchema = z.enum(["draft", "pending", "published"]);

/** Max rows per list request (GET /api/posts, GET /api/templates). */
export const MAX_LIST_LIMIT = 100;
export const DEFAULT_LIST_LIMIT = 50;

export const formattedContentSchema = z
  .object({
    linkedin: z.string().max(50_000).optional(),
    twitter: z.string().max(50_000).optional(),
  })
  .strict();

/**
 * Draft storage may hold text that is too long for a destination.
 * Publish checks only the platforms selected for that request.
 */
export const publishFormattedContentSchema = z
  .object({
    linkedin: z.string().max(50_000).optional(),
    twitter: z.string().max(50_000).optional(),
  })
  .strict();

export const publishTextLimit: Record<"linkedin" | "twitter", number> = {
  linkedin: LINKEDIN_TEXT_MAX,
  twitter: TWITTER_TEXT_MAX,
};

function tryImageHost(envValue: string | undefined): string | null {
  const v = envValue?.trim();
  if (!v) return null;
  try {
    return new URL(v).host;
  } catch {
    return null;
  }
}

/** Union of every env that describes where post images are served from (must include presign `publicUrl` host). */
const ALLOWED_IMAGE_HOSTS = new Set(
  [
    tryImageHost(process.env.R2_PUBLIC_BASE_URL),
    tryImageHost(process.env.NEXT_PUBLIC_R2_PUBLIC_URL),
    tryImageHost(process.env.R2_PUBLIC_URL),
  ].filter((h): h is string => Boolean(h)),
);

function isAllowedPersistedImageUrl(s: string): boolean {
  try {
    const url = new URL(s);
    if (ALLOWED_IMAGE_HOSTS.size > 0) {
      return url.protocol === 'https:' && ALLOWED_IMAGE_HOSTS.has(url.host);
    }
    if (url.protocol === 'https:') return true;
    if (process.env.NODE_ENV !== 'production' && url.protocol === 'http:' && url.hostname === 'localhost') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** HTTPS public URL only (R2). Data URIs are rejected — use presigned upload, not DB blobs. */
const imageUrlSchema = z
  .string()
  .max(2048)
  .refine(isAllowedPersistedImageUrl, {
    message:
      "Image URL must be https and use the same public host as your R2 config (R2_PUBLIC_BASE_URL and optional NEXT_PUBLIC_R2_PUBLIC_URL / R2_PUBLIC_URL).",
  });

/** Author-editable fields. Status and delivery receipts are server-owned. */
export const createPostSchema = z.object({
  title: z.string().max(500).optional().nullable(),
  rawContent: z.string().min(1).max(100_000),
  formattedContent: formattedContentSchema.optional(),
  imageUrl: imageUrlSchema.optional().nullable(),
});

export const patchPostSchema = createPostSchema.partial();

export const postListQuerySchema = z.object({
  status: postStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIST_LIMIT).optional(),
  offset: z.coerce.number().int().min(0).max(500_000).optional(),
});

export function resolveListPagination(q: {
  limit?: number;
  offset?: number;
}): { limit: number; offset: number } {
  return {
    limit: q.limit ?? DEFAULT_LIST_LIMIT,
    offset: q.offset ?? 0,
  };
}

/** Body for POST /api/posts/[id]/publish — persists post text, then sends selected destinations. */
export const publishPostBodySchema = z
  .object({
    publicationRequestId: z.string().uuid(),
    title: z.string().max(500).optional().nullable(),
    rawContent: z.string().min(1).max(100_000),
    formattedContent: publishFormattedContentSchema,
    imageUrl: imageUrlSchema.optional().nullable(),
    publishTo: z.array(z.enum(["linkedin", "twitter"])).min(1),
  })
  .superRefine((body, ctx) => {
    const selected = new Set(body.publishTo);
    for (const platform of selected) {
      const specific = body.formattedContent[platform]?.trim() ?? "";
      const text = specific || body.rawContent.trim();
      const limit = publishTextLimit[platform];
      if (!text) {
        ctx.addIssue({
          code: "custom",
          message: `${platform === "linkedin" ? "LinkedIn" : "Twitter / X"} text is empty.`,
          path: ["formattedContent", platform],
        });
        continue;
      }
      if (text.length > limit) {
        ctx.addIssue({
          code: "custom",
          message: `${platform === "linkedin" ? "LinkedIn" : "Twitter / X"} text must be at most ${limit} characters.`,
          path: ["formattedContent", platform],
        });
      }
    }
  });

export function textForDestination(
  platform: "linkedin" | "twitter",
  formatted: { linkedin?: string; twitter?: string },
  rawContent: string,
): string {
  const specific = formatted[platform]?.trim() ?? "";
  return specific || rawContent.trim();
}

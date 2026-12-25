import { z } from "zod";

import type { posts } from "@/lib/db/schema";

export const deliveryOutcomeSchema = z.enum([
  "confirmed",
  "failed",
  "in_progress",
  "uncertain",
  "unknown",
]);

export type DeliveryOutcome = z.infer<typeof deliveryOutcomeSchema>;

const publishPlatformSchema = z.enum(["linkedin", "twitter"]);

export const publishDestinationResultSchema = z.discriminatedUnion("ok", [
  z
    .object({
      ok: z.literal(true),
      outcome: z.literal("confirmed"),
      publishedAt: z.string(),
      urn: z.string().optional(),
      id: z.string().optional(),
    })
    .superRefine((value, ctx) => {
      if (!value.urn && !value.id) {
        ctx.addIssue({
          code: "custom",
          message: "Confirmed delivery requires urn or id.",
        });
      }
    }),
  z.object({
    ok: z.literal(false),
    outcome: z.enum(["failed", "uncertain", "blocked", "in_progress"]),
    error: z.string(),
    blocked: z.boolean().optional(),
  }),
]);

export type PublishDestinationResult = z.infer<typeof publishDestinationResultSchema>;

export const publishResultsSchema = z
  .object({
    linkedin: publishDestinationResultSchema.optional(),
    twitter: publishDestinationResultSchema.optional(),
  })
  .strict();

export type PublishResults = z.infer<typeof publishResultsSchema>;

export const postDestinationDeliverySchema = z.object({
  platform: publishPlatformSchema,
  outcome: deliveryOutcomeSchema,
  evidence: z.enum(["durable", "legacy", "none"]),
  errorMessage: z.string().optional(),
  publishedAt: z.string().optional(),
  externalId: z.string().optional(),
});

export type PostDestinationDelivery = z.infer<typeof postDestinationDeliverySchema>;

export const postPublicationSchema = z.object({
  publicationRequestId: z.string().uuid().optional(),
  destinations: z.array(postDestinationDeliverySchema),
  retryFailedEligible: z.boolean(),
});

export type PostPublication = z.infer<typeof postPublicationSchema>;

const publishPostResponseSchema = z.object({
  data: z.unknown().optional(),
  error: z.string().optional(),
  publishResults: publishResultsSchema.optional(),
  publicationRequestId: z.string().uuid().optional(),
});

export type ParsedPublishResponse = {
  ok: boolean;
  data?: unknown;
  error?: string;
  publishResults?: PublishResults;
  publicationRequestId?: string;
};

export function parsePublishResponse(
  status: number,
  body: unknown,
): ParsedPublishResponse {
  const parsed = publishPostResponseSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: "Invalid publish response." };
  }
  const value = parsed.data;
  const hasResults =
    value.publishResults &&
    (value.publishResults.linkedin !== undefined ||
      value.publishResults.twitter !== undefined);
  if (status >= 200 && status < 300 && value.data !== undefined) {
    return {
      ok: true,
      data: value.data,
      publishResults: value.publishResults,
      publicationRequestId: value.publicationRequestId,
    };
  }
  if (hasResults) {
    return {
      ok: false,
      error: value.error ?? "Publish failed",
      publishResults: value.publishResults,
      publicationRequestId: value.publicationRequestId,
    };
  }
  return { ok: false, error: value.error ?? "Publish failed" };
}

type PostRow = typeof posts.$inferSelect;

export function confirmedPublishResult(
  platform: "linkedin" | "twitter",
  payload: Record<string, unknown>,
):
  | Extract<PublishDestinationResult, { ok: true }>
  | Extract<PublishDestinationResult, { ok: false }> {
  const publishedAt = payload.publishedAt;
  if (typeof publishedAt !== "string") {
    return {
      ok: false,
      outcome: "failed",
      error: "Provider response was invalid.",
    };
  }
  if (platform === "linkedin") {
    const urn = payload.urn;
    if (typeof urn !== "string") {
      return {
        ok: false,
        outcome: "failed",
        error: "Provider response was invalid.",
      };
    }
    return { ok: true, outcome: "confirmed", urn, publishedAt };
  }
  const id = payload.id;
  if (typeof id !== "string") {
    return {
      ok: false,
      outcome: "failed",
      error: "Provider response was invalid.",
    };
  }
  return { ok: true, outcome: "confirmed", id, publishedAt };
}

export function failedPublishResult(
  error: string,
  outcome:
    | "failed"
    | "uncertain"
    | "blocked"
    | "in_progress" = "failed",
  blocked?: boolean,
): Extract<PublishDestinationResult, { ok: false }> {
  return {
    ok: false,
    outcome,
    error,
    ...(blocked ? { blocked: true } : {}),
  };
}

export function publicationFromResults(
  publicationRequestId: string | undefined,
  results: PublishResults,
  retryFailedEligible: boolean,
): PostPublication {
  const destinations: PostDestinationDelivery[] = [];
  for (const platform of ["linkedin", "twitter"] as const) {
    const result = results[platform];
    if (!result) continue;
    if (result.ok) {
      destinations.push({
        platform,
        outcome: "confirmed",
        evidence: "durable",
        publishedAt: result.publishedAt,
        externalId: result.urn ?? result.id,
      });
      continue;
    }
    const outcome =
      result.outcome === "blocked"
        ? "uncertain"
        : result.outcome === "in_progress"
          ? "in_progress"
          : result.outcome;
    destinations.push({
      platform,
      outcome,
      evidence: "durable",
      errorMessage: result.error,
    });
  }
  return {
    publicationRequestId,
    destinations,
    retryFailedEligible,
  };
}

export function mergePublicationIntoPost<T extends { publication?: PostPublication }>(
  post: T,
  publication: PostPublication | undefined,
): T {
  if (!publication) return post;
  return { ...post, publication };
}
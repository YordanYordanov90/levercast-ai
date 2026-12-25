import { and, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  publicationDestinations,
  publicationRequests,
  type posts,
} from "@/lib/db/schema";
import {
  type PostDestinationDelivery,
  type PostPublication,
} from "@/lib/validations/publish-response";
import {
  publishContentFingerprint,
  publishResultFromPayload,
} from "@/lib/posts/publication-delivery";

type PostRow = typeof posts.$inferSelect;

function legacyDestinations(
  formatted: Record<string, unknown> | null | undefined,
): PostDestinationDelivery[] {
  if (!formatted || typeof formatted !== "object") return [];
  const publish = formatted._publish;
  const pub =
    publish && typeof publish === "object" && !Array.isArray(publish)
      ? (publish as Record<string, unknown>)
      : null;
  const out: PostDestinationDelivery[] = [];

  const liText = formatted.linkedin;
  const liPub = pub?.linkedin;
  if (typeof liText === "string" && liText.length > 0 && liPub && typeof liPub === "object") {
    const meta = liPub as Record<string, unknown>;
    out.push({
      platform: "linkedin",
      outcome: "unknown",
      evidence: "legacy",
      publishedAt: typeof meta.publishedAt === "string" ? meta.publishedAt : undefined,
      externalId: typeof meta.urn === "string" ? meta.urn : undefined,
    });
  }

  const twText = formatted.twitter;
  const twPub = pub?.twitter;
  if (typeof twText === "string" && twText.length > 0 && twPub && typeof twPub === "object") {
    const meta = twPub as Record<string, unknown>;
    out.push({
      platform: "twitter",
      outcome: "unknown",
      evidence: "legacy",
      publishedAt: typeof meta.publishedAt === "string" ? meta.publishedAt : undefined,
      externalId: typeof meta.id === "string" ? meta.id : undefined,
    });
  }

  return out;
}

function mapDestinationRow(
  platform: "linkedin" | "twitter",
  row: typeof publicationDestinations.$inferSelect,
): PostDestinationDelivery {
  if (row.outcome === "confirmed") {
    const payload = row.providerPayload ?? null;
    const parsed = publishResultFromPayload(platform, payload);
    return {
      platform,
      outcome: "confirmed",
      evidence: "durable",
      publishedAt: parsed?.ok ? parsed.publishedAt : undefined,
      externalId:
        parsed && parsed.ok
          ? "urn" in parsed
            ? parsed.urn
            : parsed.id
          : undefined,
    };
  }

  return {
    platform,
    outcome: row.outcome,
    evidence: "durable",
    errorMessage: row.errorMessage ?? undefined,
  };
}

function retryFailedEligible(
  request: typeof publicationRequests.$inferSelect,
  row: PostRow,
  destinations: PostDestinationDelivery[],
): boolean {
  const hasFailed = destinations.some((d) => d.outcome === "failed");
  if (!hasFailed) return false;
  const formatted = (row.formattedContent ?? {}) as {
    linkedin?: string;
    twitter?: string;
  };
  const fingerprint = publishContentFingerprint({
    title: row.title,
    rawContent: row.rawContent,
    formattedContent: formatted,
    imageUrl: row.imageUrl,
    publishTo: destinations.map((d) => d.platform),
    linkedinAccountId: request.linkedinAccountId,
    twitterAccountId: request.twitterAccountId,
  });
  return fingerprint === request.contentFingerprint;
}

export async function publicationStateForPost(
  userId: string,
  row: PostRow,
): Promise<PostPublication | undefined> {
  const [request] = await db
    .select()
    .from(publicationRequests)
    .where(and(eq(publicationRequests.userId, userId), eq(publicationRequests.postId, row.id)))
    .orderBy(desc(publicationRequests.createdAt))
    .limit(1);

  if (!request) {
    const legacy = legacyDestinations(row.formattedContent as Record<string, unknown> | null);
    if (legacy.length === 0) return undefined;
    return {
      destinations: legacy,
      retryFailedEligible: false,
    };
  }

  const destRows = await db
    .select()
    .from(publicationDestinations)
    .where(eq(publicationDestinations.publicationRequestId, request.id));

  const destinations = destRows.map((d) =>
    mapDestinationRow(d.platform as "linkedin" | "twitter", d),
  );

  if (destinations.length === 0) {
    const legacy = legacyDestinations(row.formattedContent as Record<string, unknown> | null);
    if (legacy.length === 0) return undefined;
    return {
      publicationRequestId: request.id,
      destinations: legacy,
      retryFailedEligible: false,
    };
  }

  return {
    publicationRequestId: request.id,
    destinations,
    retryFailedEligible: retryFailedEligible(request, row, destinations),
  };
}

export async function publicationStateForPosts(
  userId: string,
  rows: PostRow[],
): Promise<Map<string, PostPublication | undefined>> {
  const result = new Map<string, PostPublication | undefined>();
  if (rows.length === 0) return result;

  const postIds = rows.map((r) => r.id);
  const requests = await db
    .select()
    .from(publicationRequests)
    .where(
      and(eq(publicationRequests.userId, userId), inArray(publicationRequests.postId, postIds)),
    )
    .orderBy(desc(publicationRequests.createdAt));

  const latestRequestByPost = new Map<string, typeof publicationRequests.$inferSelect>();
  for (const request of requests) {
    if (!latestRequestByPost.has(request.postId)) {
      latestRequestByPost.set(request.postId, request);
    }
  }

  const requestIds = [...latestRequestByPost.values()].map((r) => r.id);
  const allDestRows =
    requestIds.length === 0
      ? []
      : await db
          .select()
          .from(publicationDestinations)
          .where(inArray(publicationDestinations.publicationRequestId, requestIds));

  const destByRequest = new Map<string, typeof publicationDestinations.$inferSelect[]>();
  for (const dest of allDestRows) {
    const list = destByRequest.get(dest.publicationRequestId) ?? [];
    list.push(dest);
    destByRequest.set(dest.publicationRequestId, list);
  }

  for (const row of rows) {
    const request = latestRequestByPost.get(row.id);
    if (!request) {
      const legacy = legacyDestinations(row.formattedContent as Record<string, unknown> | null);
      result.set(
        row.id,
        legacy.length === 0
          ? undefined
          : {
              destinations: legacy,
              retryFailedEligible: false,
            },
      );
      continue;
    }

    const destRows = destByRequest.get(request.id) ?? [];
    const destinations = destRows.map((d) =>
      mapDestinationRow(d.platform as "linkedin" | "twitter", d),
    );

    if (destinations.length === 0) {
      const legacy = legacyDestinations(row.formattedContent as Record<string, unknown> | null);
      result.set(
        row.id,
        legacy.length === 0
          ? undefined
          : {
              publicationRequestId: request.id,
              destinations: legacy,
              retryFailedEligible: false,
            },
      );
      continue;
    }

    result.set(row.id, {
      publicationRequestId: request.id,
      destinations,
      retryFailedEligible: retryFailedEligible(request, row, destinations),
    });
  }

  return result;
}
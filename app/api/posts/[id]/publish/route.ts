import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbUserOrNull } from "@/lib/auth/api-user";
import { canPublishForTier, resolveEffectiveTier } from "@/lib/billing/entitlements";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { LinkedInAuthError, getLinkedInAccessTokenForUser } from "@/lib/linkedin/access-token";
import { publishMemberFeedShare } from "@/lib/linkedin/ugc-post";
import { rowToEnrichedPost } from "@/lib/mappers/post-enrichment";
import { errorName, logOperation, requestCorrelationId } from "@/lib/observability/operation-log";
import {
  claimDestinationForSend,
  ensurePublicationRequest,
  publishContentFingerprint,
  receiptMetaFromDelivery,
  recordDestinationOutcome,
  type PublishPlatform,
} from "@/lib/posts/publication-delivery";
import { checkRateLimit } from "@/lib/rate-limit";
import { TwitterAuthError, getTwitterAccessTokenForUser } from "@/lib/twitter/access-token";
import { postTweet } from "@/lib/twitter/tweet";
import { publishPostBodySchema, textForDestination } from "@/lib/validations/post";
import {
  confirmedPublishResult,
  failedPublishResult,
  type PublishDestinationResult,
  type PublishResults,
} from "@/lib/validations/publish-response";

const idParamSchema = z.string().uuid();

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function postDraftChanged(
  before: typeof posts.$inferSelect,
  after: typeof posts.$inferSelect,
): boolean {
  return (
    before.rawContent !== after.rawContent ||
    before.title !== after.title ||
    before.imageUrl !== after.imageUrl ||
    JSON.stringify(before.formattedContent) !== JSON.stringify(after.formattedContent)
  );
}

function mergeFormattedForPublish(
  existing: unknown,
  patch: { linkedin?: string; twitter?: string },
  meta: { linkedin?: { urn: string; publishedAt: string }; twitter?: { id: string; publishedAt: string } },
): Record<string, unknown> {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  if (patch.linkedin !== undefined) base.linkedin = patch.linkedin;
  if (patch.twitter !== undefined) base.twitter = patch.twitter;
  const prevPublish =
    base._publish && typeof base._publish === "object" && !Array.isArray(base._publish)
      ? (base._publish as Record<string, unknown>)
      : {};
  base._publish = {
    ...prevPublish,
    ...(meta.linkedin ? { linkedin: meta.linkedin } : {}),
    ...(meta.twitter ? { twitter: meta.twitter } : {}),
  };
  return base;
}

function blockedOutcome(message: string): "uncertain" | "in_progress" | "blocked" {
  if (message.toLowerCase().includes("uncertain")) return "uncertain";
  if (message.toLowerCase().includes("in progress")) return "in_progress";
  return "blocked";
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getDbUserOrNull();
  if (!user) return jsonError("Unauthorized", 401);

  const { tier } = await resolveEffectiveTier(user.clerkId);
  if (!canPublishForTier(tier)) {
    logOperation({
      operation: "publish",
      outcome: "denied",
      status: 403,
      requestId: requestCorrelationId(req),
    });
    return jsonError("Publishing is not available on your plan", 403);
  }

  const rl = await checkRateLimit("publish", user.id, {
    route: "/api/posts/[id]/publish",
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: rl.errorMessage ?? "Too many requests. Please slow down." },
      { status: rl.status ?? 429, headers: rl.headers },
    );
  }

  const { id } = await ctx.params;
  const idParsed = idParamSchema.safeParse(id);
  if (!idParsed.success) return jsonError("Invalid id", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = publishPostBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid body", 400);
  }

  const d = parsed.data;
  const started = Date.now();
  const requestId = requestCorrelationId(req);

  const [row] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, idParsed.data), eq(posts.userId, user.id)))
    .limit(1);

  if (!row) return jsonError("Not found", 404);

  const wantsLinkedIn = d.publishTo.includes("linkedin");
  const wantsTwitter = d.publishTo.includes("twitter");
  if (!wantsLinkedIn && !wantsTwitter) {
    return jsonError("No supported publish target", 400);
  }

  const linkedinText = wantsLinkedIn
    ? textForDestination("linkedin", d.formattedContent, d.rawContent)
    : "";
  const twitterText = wantsTwitter
    ? textForDestination("twitter", d.formattedContent, d.rawContent)
    : "";

  let linkedinAccess: { accessToken: string; personId: string } | undefined;
  let twitterAccess: { accessToken: string; userId: string } | undefined;
  try {
    if (wantsLinkedIn) linkedinAccess = await getLinkedInAccessTokenForUser(user.id);
    if (wantsTwitter) twitterAccess = await getTwitterAccessTokenForUser(user.id);
  } catch (e) {
    if (e instanceof LinkedInAuthError || e instanceof TwitterAuthError) {
      const status = e.code === "expired" ? 409 : e.code === "not_connected" ? 403 : 500;
      logOperation({
        operation: "publish",
        outcome: "denied",
        provider: e instanceof LinkedInAuthError ? "linkedin" : "twitter",
        durationMs: Date.now() - started,
        requestId,
        status,
      });
      return jsonError(e.message, status);
    }
    logOperation({
      operation: "publish",
      outcome: "error",
      provider: errorName(e),
      durationMs: Date.now() - started,
      requestId,
      status: 500,
    });
    return jsonError("Could not read a connected account.", 500);
  }

  const contentFingerprint = publishContentFingerprint({
    title: d.title,
    rawContent: d.rawContent,
    formattedContent: d.formattedContent,
    imageUrl: d.imageUrl,
    publishTo: d.publishTo,
    linkedinAccountId: linkedinAccess?.personId ?? null,
    twitterAccountId: twitterAccess?.userId ?? null,
  });

  const ensured = await ensurePublicationRequest({
    publicationRequestId: d.publicationRequestId,
    userId: user.id,
    postId: idParsed.data,
    contentFingerprint,
    linkedinAccountId: linkedinAccess?.personId ?? null,
    twitterAccountId: twitterAccess?.userId ?? null,
  });
  if (!ensured.ok) {
    return jsonError(ensured.message, ensured.status);
  }

  const publishResults: PublishResults = {};
  const meta: {
    linkedin?: { urn: string; publishedAt: string };
    twitter?: { id: string; publishedAt: string };
  } = {};

  const destinations: { platform: PublishPlatform; text: string; send: () => Promise<Record<string, unknown>> }[] =
    [];
  if (wantsLinkedIn && linkedinAccess) {
    destinations.push({
      platform: "linkedin",
      text: linkedinText,
      send: async () => {
        const { urn } = await publishMemberFeedShare({
          accessToken: linkedinAccess.accessToken,
          personId: linkedinAccess.personId,
          text: linkedinText,
        });
        const publishedAt = new Date().toISOString();
        return { urn, publishedAt };
      },
    });
  }
  if (wantsTwitter && twitterAccess) {
    destinations.push({
      platform: "twitter",
      text: twitterText,
      send: async () => {
        const { id: tweetId } = await postTweet({
          accessToken: twitterAccess.accessToken,
          text: twitterText,
        });
        const publishedAt = new Date().toISOString();
        return { id: tweetId, publishedAt };
      },
    });
  }

  for (const destination of destinations) {
    const claim = await claimDestinationForSend({
      publicationRequestId: d.publicationRequestId,
      platform: destination.platform,
      sentText: destination.text,
    });

    if (claim.action === "blocked") {
      publishResults[destination.platform] = failedPublishResult(
        claim.message,
        blockedOutcome(claim.message),
        true,
      );
      continue;
    }

    if (claim.action === "reuse") {
      const payload = claim.providerPayload ?? {};
      const reused = confirmedPublishResult(destination.platform, payload);
      if (reused.ok) {
        publishResults[destination.platform] = reused;
        Object.assign(meta, receiptMetaFromDelivery(destination.platform, payload));
      } else {
        publishResults[destination.platform] = reused;
      }
      continue;
    }

    let providerPayload: Record<string, unknown> | null = null;
    try {
      providerPayload = await destination.send();
      try {
        await recordDestinationOutcome({
          publicationRequestId: d.publicationRequestId,
          platform: destination.platform,
          outcome: "confirmed",
          providerPayload,
        });
      } catch {
        await recordDestinationOutcome({
          publicationRequestId: d.publicationRequestId,
          platform: destination.platform,
          outcome: "uncertain",
          providerPayload,
          errorMessage: "Delivery may have succeeded but could not be recorded.",
        }).catch(() => undefined);
        publishResults[destination.platform] = failedPublishResult(
          `${destination.platform === "linkedin" ? "LinkedIn" : "Twitter / X"} delivery is uncertain. Verify on the network before retrying.`,
          "uncertain",
        );
        continue;
      }
    } catch {
      const providerError =
        destination.platform === "linkedin" ? "LinkedIn publish failed" : "Twitter / X publish failed";
      logOperation({
        operation: "publish",
        outcome: "error",
        provider: destination.platform,
        durationMs: Date.now() - started,
        requestId,
        status: 502,
      });
      await recordDestinationOutcome({
        publicationRequestId: d.publicationRequestId,
        platform: destination.platform,
        outcome: "failed",
        errorMessage: providerError,
      });
      publishResults[destination.platform] = failedPublishResult(providerError);
      continue;
    }

    const recorded = confirmedPublishResult(destination.platform, providerPayload);
    if (!recorded.ok) {
      publishResults[destination.platform] = recorded;
      continue;
    }
    publishResults[destination.platform] = recorded;
    Object.assign(meta, receiptMetaFromDelivery(destination.platform, providerPayload));
  }

  const [currentBeforeWrite] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, idParsed.data), eq(posts.userId, user.id)))
    .limit(1);
  if (!currentBeforeWrite) return jsonError("Not found", 404);

  if (!meta.linkedin && !meta.twitter) {
    const errors = destinations
      .map((d) => publishResults[d.platform])
      .filter((r): r is Extract<PublishDestinationResult, { ok: false }> => Boolean(r && !r.ok))
      .map((r) => r.error);
    const msg = errors.filter(Boolean).join(" | ") || "Publish failed";
    const blocked = destinations.some((dest) => {
      const r = publishResults[dest.platform];
      return r && !r.ok && r.blocked;
    });
    return NextResponse.json(
      {
        error: msg,
        publishResults,
        publicationRequestId: d.publicationRequestId,
        data: await rowToEnrichedPost(user.id, currentBeforeWrite),
      },
      { status: blocked ? 409 : 502, headers: rl.headers },
    );
  }

  const current = currentBeforeWrite;

  const draftChangedDuringPublish = postDraftChanged(row, current);

  const platformPatch: { linkedin?: string; twitter?: string } = {};
  if (!draftChangedDuringPublish) {
    if (wantsLinkedIn) platformPatch.linkedin = linkedinText;
    if (wantsTwitter) platformPatch.twitter = twitterText;
  }

  const nextFormatted = mergeFormattedForPublish(
    draftChangedDuringPublish ? current.formattedContent : row.formattedContent,
    platformPatch,
    meta,
  );

  const [updated] = await db
    .update(posts)
    .set({
      title: draftChangedDuringPublish ? current.title : (d.title ?? null),
      rawContent: draftChangedDuringPublish ? current.rawContent : d.rawContent,
      formattedContent: nextFormatted,
      imageUrl: draftChangedDuringPublish ? current.imageUrl : (d.imageUrl ?? null),
      status: "published",
    })
    .where(and(eq(posts.id, idParsed.data), eq(posts.userId, user.id)))
    .returning();

  if (!updated) return jsonError("Not found", 404);
  return NextResponse.json(
    {
      data: await rowToEnrichedPost(user.id, updated),
      publishResults,
      publicationRequestId: d.publicationRequestId,
    },
    { headers: rl.headers },
  );
}
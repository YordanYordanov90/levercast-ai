import { createHash } from "crypto";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { publicationDestinations, publicationRequests } from "@/lib/db/schema";
import { textForDestination } from "@/lib/validations/post";

export type PublishPlatform = "linkedin" | "twitter";

export function publishContentFingerprint(input: {
  title: string | null | undefined;
  rawContent: string;
  formattedContent: { linkedin?: string; twitter?: string };
  imageUrl: string | null | undefined;
  publishTo: PublishPlatform[];
  linkedinAccountId: string | null;
  twitterAccountId: string | null;
}): string {
  const formatted: Record<string, string> = {};
  for (const platform of input.publishTo) {
    formatted[platform] = textForDestination(
      platform,
      input.formattedContent,
      input.rawContent,
    );
  }
  const canonical = JSON.stringify({
    title: input.title ?? null,
    rawContent: input.rawContent,
    formatted,
    imageUrl: input.imageUrl ?? null,
    linkedinAccountId: input.linkedinAccountId,
    twitterAccountId: input.twitterAccountId,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

type DeliveryOutcome = "in_progress" | "confirmed" | "failed" | "uncertain";

export type DestinationClaim =
  | { action: "send" }
  | { action: "reuse"; outcome: DeliveryOutcome; providerPayload: Record<string, unknown> | null }
  | { action: "blocked"; message: string };

export async function ensurePublicationRequest(input: {
  publicationRequestId: string;
  userId: string;
  postId: string;
  contentFingerprint: string;
  linkedinAccountId: string | null;
  twitterAccountId: string | null;
}): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const [existing] = await db
    .select()
    .from(publicationRequests)
    .where(eq(publicationRequests.id, input.publicationRequestId))
    .limit(1);

  if (!existing) {
    await db
      .insert(publicationRequests)
      .values({
        id: input.publicationRequestId,
        userId: input.userId,
        postId: input.postId,
        contentFingerprint: input.contentFingerprint,
        linkedinAccountId: input.linkedinAccountId,
        twitterAccountId: input.twitterAccountId,
      })
      .onConflictDoNothing();

    const [created] = await db
      .select()
      .from(publicationRequests)
      .where(eq(publicationRequests.id, input.publicationRequestId))
      .limit(1);

    if (!created) {
      return {
        ok: false,
        status: 500,
        message: "Could not create publication request.",
      };
    }

    if (
      created.userId !== input.userId ||
      created.postId !== input.postId ||
      created.contentFingerprint !== input.contentFingerprint ||
      created.linkedinAccountId !== input.linkedinAccountId ||
      created.twitterAccountId !== input.twitterAccountId
    ) {
      return {
        ok: false,
        status: 409,
        message: "This publication request belongs to another post or account.",
      };
    }
    return { ok: true };
  }

  if (existing.userId !== input.userId || existing.postId !== input.postId) {
    return {
      ok: false,
      status: 409,
      message: "This publication request belongs to another post or account.",
    };
  }
  if (existing.contentFingerprint !== input.contentFingerprint) {
    return {
      ok: false,
      status: 409,
      message: "Draft or connected account changed. Confirm a new publication.",
    };
  }
  if (
    existing.linkedinAccountId !== input.linkedinAccountId ||
    existing.twitterAccountId !== input.twitterAccountId
  ) {
    return {
      ok: false,
      status: 409,
      message: "Connected account changed. Confirm a new publication.",
    };
  }
  return { ok: true };
}

export async function claimDestinationForSend(input: {
  publicationRequestId: string;
  platform: PublishPlatform;
  sentText: string;
}): Promise<DestinationClaim> {
  const inserted = await db
    .insert(publicationDestinations)
    .values({
      publicationRequestId: input.publicationRequestId,
      platform: input.platform,
      outcome: "in_progress",
      sentText: input.sentText,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) {
    return { action: "send" };
  }

  const [row] = await db
    .select()
    .from(publicationDestinations)
    .where(
      and(
        eq(publicationDestinations.publicationRequestId, input.publicationRequestId),
        eq(publicationDestinations.platform, input.platform),
      ),
    )
    .limit(1);

  if (!row) {
    return { action: "send" };
  }

  if (row.outcome === "confirmed") {
    return {
      action: "reuse",
      outcome: row.outcome,
      providerPayload: row.providerPayload ?? null,
    };
  }

  if (row.outcome === "in_progress") {
    return {
      action: "blocked",
      message: `${platformLabel(input.platform)} publish is already in progress for this confirmation.`,
    };
  }

  if (row.outcome === "uncertain") {
    return {
      action: "blocked",
      message: `${platformLabel(input.platform)} delivery is uncertain. Verify on the network before retrying.`,
    };
  }

  const [reclaimed] = await db
    .update(publicationDestinations)
    .set({
      outcome: "in_progress",
      sentText: input.sentText,
      errorMessage: null,
      providerPayload: null,
    })
    .where(
      and(
        eq(publicationDestinations.id, row.id),
        eq(publicationDestinations.outcome, "failed"),
      ),
    )
    .returning();

  if (reclaimed) {
    return { action: "send" };
  }

  const [latest] = await db
    .select()
    .from(publicationDestinations)
    .where(eq(publicationDestinations.id, row.id))
    .limit(1);

  if (latest?.outcome === "confirmed") {
    return {
      action: "reuse",
      outcome: latest.outcome,
      providerPayload: latest.providerPayload ?? null,
    };
  }

  return {
    action: "blocked",
    message: `${platformLabel(input.platform)} publish is already in progress for this confirmation.`,
  };
}

export async function recordDestinationOutcome(input: {
  publicationRequestId: string;
  platform: PublishPlatform;
  outcome: Extract<DeliveryOutcome, "confirmed" | "failed" | "uncertain">;
  providerPayload?: Record<string, unknown> | null;
  errorMessage?: string | null;
}): Promise<void> {
  await db
    .update(publicationDestinations)
    .set({
      outcome: input.outcome,
      providerPayload: input.providerPayload ?? null,
      errorMessage: input.errorMessage ?? null,
    })
    .where(
      and(
        eq(publicationDestinations.publicationRequestId, input.publicationRequestId),
        eq(publicationDestinations.platform, input.platform),
      ),
    );
}

function platformLabel(platform: PublishPlatform): string {
  return platform === "linkedin" ? "LinkedIn" : "Twitter / X";
}

export function publishResultFromPayload(
  platform: PublishPlatform,
  payload: Record<string, unknown> | null,
):
  | { ok: true; urn: string; publishedAt: string }
  | { ok: true; id: string; publishedAt: string }
  | null {
  if (!payload) return null;
  const publishedAt = payload.publishedAt;
  if (typeof publishedAt !== "string") return null;

  if (platform === "linkedin") {
    const urn = payload.urn;
    if (typeof urn !== "string") return null;
    return { ok: true, urn, publishedAt };
  }

  const id = payload.id;
  if (typeof id !== "string") return null;
  return { ok: true, id, publishedAt };
}

export function receiptMetaFromDelivery(
  platform: PublishPlatform,
  payload: Record<string, unknown> | null,
): { linkedin?: { urn: string; publishedAt: string }; twitter?: { id: string; publishedAt: string } } {
  if (!payload || typeof payload.publishedAt !== "string") return {};
  if (platform === "linkedin" && typeof payload.urn === "string") {
    return { linkedin: { urn: payload.urn, publishedAt: payload.publishedAt } };
  }
  if (platform === "twitter" && typeof payload.id === "string") {
    return { twitter: { id: payload.id, publishedAt: payload.publishedAt } };
  }
  return {};
}
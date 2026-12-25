/**
 * Author edits may replace platform text. Delivery receipts live under `_publish`
 * and stay with the stored post.
 */
export function mergeAuthorFormattedContent(
  existing: unknown,
  incoming: { linkedin?: string; twitter?: string },
): Record<string, unknown> {
  const prev =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {};

  const next: Record<string, unknown> = {};
  if (incoming.linkedin !== undefined) next.linkedin = incoming.linkedin;
  if (incoming.twitter !== undefined) next.twitter = incoming.twitter;
  if (prev._publish !== undefined) next._publish = prev._publish;
  return next;
}

export function publishReceipt(formatted: unknown): unknown {
  if (!formatted || typeof formatted !== "object" || Array.isArray(formatted)) return undefined;
  return (formatted as Record<string, unknown>)._publish;
}

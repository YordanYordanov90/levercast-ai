export type OperationOutcome = "ok" | "denied" | "error";

export interface OperationLog {
  operation: string;
  outcome: OperationOutcome;
  provider?: string;
  durationMs?: number;
  requestId?: string;
  status?: number;
}

/**
 * Sanitized diagnostic line. Callers must not pass tokens, signed URLs,
 * prompts, post text, or raw provider payloads.
 */
export function logOperation(event: OperationLog): void {
  const line = {
    requestId: event.requestId ?? "none",
    operation: event.operation,
    provider: event.provider ?? "none",
    durationMs: event.durationMs ?? 0,
    outcome: event.outcome,
    ...(event.status !== undefined ? { status: event.status } : {}),
  };
  if (event.outcome === "ok") {
    console.info("[operation]", line);
    return;
  }
  console.error("[operation]", line);
}

export function requestCorrelationId(req: Request): string {
  const header = req.headers.get("x-request-id")?.trim();
  if (header && header.length <= 200) return header;
  return crypto.randomUUID();
}

export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}

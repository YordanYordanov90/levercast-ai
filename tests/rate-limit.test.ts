import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkRateLimit } from "@/lib/rate-limit";

const limit = vi.hoisted(() => vi.fn());
vi.mock("@upstash/redis", () => ({ Redis: class {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = vi.fn();
    limit = limit;
  },
}));

beforeEach(() => {
  vi.stubGlobal("__levercastRatelimit", undefined);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.invalid");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  limit.mockReset();
});

it("reports Redis DNS failures without exposing provider messages or identifiers", async () => {
  limit.mockRejectedValueOnce(new Error("test-token", { cause: { code: "ENOTFOUND" } }));
  const result = await checkRateLimit("oauthStart", "private-user");
  expect(result).toMatchObject({ ok: false, skipped: false, status: 503 });
  expect(console.error).toHaveBeenCalledWith(
    "[rate-limit] Check unavailable",
    { kind: "oauthStart", route: "unknown", reason: "ENOTFOUND" },
  );
});

it("rejects an SDK timeout even when marked successful, then recovers", async () => {
  limit.mockResolvedValueOnce({ success: true, reason: "timeout" });
  expect(await checkRateLimit("oauthStart", "user")).toMatchObject({ ok: false, status: 503 });
  limit.mockResolvedValueOnce({ success: true, limit: 10, remaining: 9, reset: 1000 });
  expect(await checkRateLimit("oauthStart", "user")).toMatchObject({
    ok: true,
    headers: { "X-RateLimit-Remaining": "9" },
  });
});

it("preserves retry headers for an actual denial", async () => {
  limit.mockResolvedValueOnce({ success: false, limit: 10, remaining: 0, reset: Date.now() + 30000 });
  expect(await checkRateLimit("oauthStart", "user")).toMatchObject({
    ok: false, status: 429, headers: { "Retry-After": "30" },
  });
});

it("rejects missing production configuration before calling Redis", async () => {
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  expect(await checkRateLimit("oauthStart", "user")).toMatchObject({ ok: false, status: 503 });
  expect(limit).not.toHaveBeenCalled();
});

import { afterEach, expect, it, vi } from "vitest";
import { GET as linkedin } from "@/app/api/auth/linkedin/route";
import { GET as twitter } from "@/app/api/auth/twitter/route";
import {
  LINKEDIN_OAUTH_STATE_COOKIE,
  TWITTER_OAUTH_CODE_VERIFIER_COOKIE,
  TWITTER_OAUTH_STATE_COOKIE,
} from "@/lib/oauth/constants";

const check = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/api-user", () => ({ getDbUserOrNull: async () => ({ id: "fixture-user" }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: check }));

afterEach(() => {
  vi.unstubAllEnvs();
  check.mockReset();
});

it.each([
  ["linkedin", linkedin, "www.linkedin.com", LINKEDIN_OAUTH_STATE_COOKIE],
  ["twitter", twitter, "twitter.com", TWITTER_OAUTH_STATE_COOKIE],
] as const)("only starts %s with a confirmed allowance and matching callback", async (platform, start, host, cookie) => {
  const request = new Request("https://preview.example.com/api/auth/" + platform);
  const prefix = platform.toUpperCase();
  const callback = request.url + "/callback";
  vi.stubEnv(prefix + "_CLIENT_ID", "test-client");
  vi.stubEnv(prefix + "_CLIENT_SECRET", "test-secret");
  vi.stubEnv(prefix + "_REDIRECT_URI", callback);

  check.mockResolvedValueOnce({ ok: false, status: 503, headers: {} });
  const denied = await start(request);
  expect(denied.cookies.getAll()).toHaveLength(0);
  expect(denied.headers.get("location")).toBe(new URL(request.url).origin + "/settings?error=" + platform + "_unavailable");

  check.mockResolvedValueOnce({ ok: true, headers: {} });
  const response = await start(request);
  expect(check).toHaveBeenLastCalledWith("oauthStart", "fixture-user", { route: "/api/auth/" + platform });
  const destination = new URL(response.headers.get("location")!);
  expect(destination.hostname).toBe(host);
  expect(destination.searchParams.get("redirect_uri")).toBe(callback);
  const state = response.cookies.get(cookie);
  expect(state?.httpOnly).toBe(true);
  expect(destination.searchParams.get("state")).toBe(state?.value);
  if (platform === "twitter") {
    expect(response.cookies.get(TWITTER_OAUTH_CODE_VERIFIER_COOKIE)?.httpOnly).toBe(true);
    expect(destination.searchParams.get("code_challenge_method")).toBe("S256");
  }
});

import { NextResponse } from "next/server";

import { getDbUserOrNull } from "@/lib/auth/api-user";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestClientIp } from "@/lib/request-client-ip";
import type { SocialPlatformKey } from "@/types/integrations";

/** Only start an OAuth handshake after authentication and a successful rate check. */
export async function oauthStartRedirect(request: Request, provider: SocialPlatformKey) {
  const user = await getDbUserOrNull();
  const path = user ? "/settings" : "/sign-in";
  const url = new URL(path, request.url);
  const prefix = user ? provider : "oauth";
  const key = user ? user.id : `ip:${getRequestClientIp(request)}`;

  let result;
  try {
    result = await checkRateLimit("oauthStart", key, { route: `/api/auth/${provider}` });
  } catch {
    console.error("[oauth] Rate check unavailable", { provider });
    url.searchParams.set("error", `${prefix}_unavailable`);
    return NextResponse.redirect(url);
  }

  if (!result.ok) {
    const reason = result.status === 503 ? "unavailable" : "rate_limit";
    url.searchParams.set("error", `${prefix}_${reason}`);
    return NextResponse.redirect(url, { headers: result.headers });
  }
  return user ? null : NextResponse.redirect(url);
}

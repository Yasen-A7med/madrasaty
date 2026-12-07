import { NextResponse } from "next/server";
import {
  resolveAuthenticatedOAuthRedirect,
  resolveOAuthRoleIntent,
} from "@/application/auth/google-oauth-post-signin";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";

/**
 * Handles Supabase PKCE OAuth and email verification callbacks,
 * syncs profile records idempotently, supports teacher roleIntent,
 * and routes users cleanly to their workspace.
 */
export async function GET(request: Request) {
  const ip = await getClientIpHint();
  const rl = await checkRateLimit(`auth:callback:${ip}`, {
    limit: 25,
    windowMs: 60_000,
  });
  const origin = resolveServerRequestOrigin(request);
  if (!rl.allowed) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextParam = requestUrl.searchParams.get("next");
  const roleParam = requestUrl.searchParams.get("role");

  const safeNext =
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    !nextParam.startsWith("/onboarding") &&
    !nextParam.startsWith("/login")
      ? nextParam
      : null;

  const roleIntent = resolveOAuthRoleIntent(roleParam, safeNext);
  const fallbackErrorRoute = roleIntent === "teacher" ? "/teacher/login" : "/login";

  if (!code) {
    return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=missing_code`, origin));
  }

  const supabase = await createSupabaseServerClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=oauth_failed`, origin));
  }

  const routeResult = await resolveAuthenticatedOAuthRedirect(supabase, {
    safeNext,
    roleIntent,
  });

  if (!routeResult.ok) {
    return NextResponse.redirect(
      new URL(`${fallbackErrorRoute}?error=${routeResult.errorCode}`, origin)
    );
  }

  return NextResponse.redirect(new URL(routeResult.path, origin));
}

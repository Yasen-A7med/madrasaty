import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { resolveOAuthRoleIntent } from "@/application/auth/google-oauth-post-signin";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  signGoogleOAuthStatePayload,
} from "@/infrastructure/security/oauth-state";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";

function sanitizeNextPath(nextRaw: string | null): string | null {
  if (!nextRaw || !nextRaw.startsWith("/") || nextRaw.startsWith("//")) {
    return null;
  }
  if (
    nextRaw.startsWith("/onboarding") ||
    nextRaw.startsWith("/login") ||
    nextRaw.startsWith("/register")
  ) {
    return null;
  }
  return nextRaw;
}

/**
 * Shared direct Google OAuth 2.0 entry handler powering both:
 * - GET /api/auth/google-login
 * - GET /api/auth/google-signup (e.g. /api/auth/google-signup?role=teacher)
 */
export async function handleGoogleOAuthStart(
  request: Request,
  options: { readonly mode: "login" | "signup" }
): Promise<NextResponse> {
  const ip = await getClientIpHint();
  const rl = await checkRateLimit(`auth:google-${options.mode}:${ip}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const origin = resolveServerRequestOrigin(request);
  const { searchParams } = new URL(request.url);
  const rawNext = sanitizeNextPath(searchParams.get("next"));
  const roleIntent = resolveOAuthRoleIntent(searchParams.get("role"), rawNext);
  const next = rawNext ?? (roleIntent === "teacher" ? "/teacher" : null);

  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  const errorBase = roleIntent === "teacher" ? "/teacher/login" : "/login";
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL(`${errorBase}?error=oauth_config`, origin));
  }

  const nonce = crypto.randomBytes(16).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ nonce, next, role: roleIntent, iat: Date.now() }),
    "utf8"
  ).toString("base64url");
  const sig = signGoogleOAuthStatePayload(payloadB64);
  const state = `${payloadB64}.${sig}`;

  const redirectUri = `${origin}/api/auth/google-callback`;
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(googleAuthUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return response;
}

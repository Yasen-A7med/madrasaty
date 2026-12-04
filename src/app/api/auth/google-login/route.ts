import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";
import { resolveSigningSecret } from "@/lib/env";

const OAUTH_STATE_COOKIE = "modarrag_google_oauth_state";

function signStatePayload(payloadB64: string): string {
  const secret = resolveSigningSecret("oauth");
  return crypto
    .createHmac("sha256", secret)
    .update(`modarrag-google-oauth:${payloadB64}`)
    .digest("base64url");
}

function sanitizeNextPath(nextRaw: string | null): string | null {
  if (!nextRaw || !nextRaw.startsWith("/") || nextRaw.startsWith("//")) {
    return null;
  }
  if (nextRaw.startsWith("/onboarding") || nextRaw.startsWith("/login")) {
    return null;
  }
  return nextRaw;
}

/**
 * Initiates direct Google OAuth 2.0 using canonical origin + signed expiring state cookie.
 */
export async function GET(request: Request) {
  const ip = await getClientIpHint();
  const rl = await checkRateLimit(`auth:google-login:${ip}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const origin = resolveServerRequestOrigin(request);
  const { searchParams } = new URL(request.url);
  const next = sanitizeNextPath(searchParams.get("next"));

  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=oauth_config", origin));
  }

  const nonce = crypto.randomBytes(16).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ nonce, next, iat: Date.now() }),
    "utf8"
  ).toString("base64url");
  const sig = signStatePayload(payloadB64);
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
  response.cookies.set(OAUTH_STATE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return response;
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  resolveAuthenticatedOAuthRedirect,
  resolveOAuthRoleIntent,
  type OAuthRoleIntent,
} from "@/application/auth/google-oauth-post-signin";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  signGoogleOAuthStatePayload,
} from "@/infrastructure/security/oauth-state";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { isSameOriginRequest, resolveServerRequestOrigin } from "@/lib/auth-origin";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/infrastructure/supabase/database.types";

const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;

function parseCookiesHeader(cookieHeader: string): Array<{ name: string; value: string }> {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf("=");
      if (idx === -1) return { name: part, value: "" };
      return { name: part.slice(0, idx), value: part.slice(idx + 1) };
    });
}

/**
 * GET: Direct OAuth authorization code callback displaying madrasaty-eg.vercel.app on Google consent.
 */
export async function GET(request: Request) {
  const origin = resolveServerRequestOrigin(request);
  const ip = await getClientIpHint();
  const rl = await checkRateLimit(`auth:google-cb-get:${ip}`, {
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");

  if (!code || !stateParam) {
    return NextResponse.redirect(new URL("/login?error=missing_code", origin));
  }

  const [payloadB64, providedSig] = stateParam.split(".");
  if (!payloadB64 || !providedSig) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const expectedSig = signGoogleOAuthStatePayload(payloadB64);
  const sigBuf = Buffer.from(providedSig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const parsedCookies = parseCookiesHeader(request.headers.get("cookie") || "");
  const cookieNonce = parsedCookies.find((c) => c.name === GOOGLE_OAUTH_STATE_COOKIE)?.value;

  let safeNext: string | null = null;
  let roleIntent: OAuthRoleIntent = "student";
  try {
    const parsedState = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { nonce?: string; next?: string | null; role?: string | null; iat?: number };

    const now = Date.now();
    if (
      !cookieNonce ||
      parsedState.nonce !== cookieNonce ||
      typeof parsedState.iat !== "number" ||
      now - parsedState.iat > OAUTH_STATE_MAX_AGE_MS ||
      parsedState.iat > now + 60_000
    ) {
      return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
    }
    if (
      typeof parsedState.next === "string" &&
      parsedState.next.startsWith("/") &&
      !parsedState.next.startsWith("//") &&
      !parsedState.next.startsWith("/onboarding")
    ) {
      safeNext = parsedState.next;
    }
    roleIntent = resolveOAuthRoleIntent(parsedState.role, safeNext);
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const fallbackErrorRoute = roleIntent === "teacher" ? "/teacher/login" : "/login";

  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=oauth_config`, origin));
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google-callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      id_token?: string;
      access_token?: string;
    };

    if (!tokenRes.ok || !tokenData.id_token) {
      return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=oauth_failed`, origin));
    }

    const env = getPublicEnv();
    const pendingCookies: Array<{
      name: string;
      value: string;
      options: Record<string, unknown>;
    }> = [];

    const supabase = createServerClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return parsedCookies;
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              pendingCookies.push({
                name,
                value,
                options: options as Record<string, unknown>,
              });
            });
          },
        },
      }
    );

    const { error: idTokenErr } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: tokenData.id_token,
      access_token: tokenData.access_token,
    });

    if (idTokenErr) {
      return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=oauth_failed`, origin));
    }

    const routeResult = await resolveAuthenticatedOAuthRedirect(supabase, {
      safeNext,
      roleIntent,
    });
    const targetUrl = routeResult.ok
      ? new URL(routeResult.path, origin)
      : new URL(`${fallbackErrorRoute}?error=${routeResult.errorCode}`, origin);

    const response = NextResponse.redirect(targetUrl);
    for (const item of pendingCookies) {
      response.cookies.set(item.name, item.value, item.options);
    }
    response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  } catch {
    return NextResponse.redirect(new URL(`${fallbackErrorRoute}?error=oauth_failed`, origin));
  }
}

/**
 * POST: Direct Google Identity Services (GIS) popup credential verification using
 * signInWithIdToken (zero Supabase domain on Google prompt and zero client secret required).
 */
export async function POST(request: Request) {
  try {
    const expectedOrigin = resolveServerRequestOrigin(request);
    if (!isSameOriginRequest(request, expectedOrigin)) {
      return NextResponse.json(
        { ok: false, message: "طلب غير مصرح به." },
        { status: 403 }
      );
    }

    const ip = await getClientIpHint();
    const rl = await checkRateLimit(`auth:google-cb-post:${ip}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, message: "محاولات متكررة، يرجى الانتظار قليلاً." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      idToken?: string;
      next?: string;
      roleIntent?: string;
    };
    const idToken = body.idToken?.trim();
    if (!idToken || idToken.length > 4096) {
      return NextResponse.json(
        { ok: false, message: "رمز التحقق من Google غير موجود." },
        { status: 400 }
      );
    }

    const safeNext =
      typeof body.next === "string" &&
      body.next.startsWith("/") &&
      !body.next.startsWith("//") &&
      !body.next.startsWith("/onboarding")
        ? body.next
        : null;
    const roleIntent = resolveOAuthRoleIntent(body.roleIntent, safeNext);

    const env = getPublicEnv();
    const parsedCookies = parseCookiesHeader(request.headers.get("cookie") || "");
    const pendingCookies: Array<{
      name: string;
      value: string;
      options: Record<string, unknown>;
    }> = [];

    const supabase = createServerClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return parsedCookies;
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              pendingCookies.push({
                name,
                value,
                options: options as Record<string, unknown>,
              });
            });
          },
        },
      }
    );

    const { error: idTokenErr } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken,
    });

    if (idTokenErr) {
      return NextResponse.json(
        {
          ok: false,
          message: "تعذر التحقق من حساب Google عبر المصادقة.",
        },
        { status: 401 }
      );
    }

    const routeResult = await resolveAuthenticatedOAuthRedirect(supabase, {
      safeNext,
      roleIntent,
    });
    if (!routeResult.ok) {
      const errResp = NextResponse.json(
        { ok: false, message: "هذا الحساب غير مفعل حالياً." },
        { status: 403 }
      );
      for (const item of pendingCookies) {
        errResp.cookies.set(item.name, item.value, item.options);
      }
      return errResp;
    }

    const okResp = NextResponse.json({ ok: true, redirectTo: routeResult.path });
    for (const item of pendingCookies) {
      okResp.cookies.set(item.name, item.value, item.options);
    }
    return okResp;
  } catch {
    return NextResponse.json(
      { ok: false, message: "تعذر إتمام تسجيل الدخول بحساب Google." },
      { status: 500 }
    );
  }
}

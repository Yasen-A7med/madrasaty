import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";
import { getPublicEnv, resolveSigningSecret } from "@/lib/env";
import type { Database } from "@/infrastructure/supabase/database.types";

const OAUTH_STATE_COOKIE = "modarrag_google_oauth_state";
const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;

function signStatePayload(payloadB64: string): string {
  const secret = resolveSigningSecret("oauth");
  return crypto
    .createHmac("sha256", secret)
    .update(`modarrag-google-oauth:${payloadB64}`)
    .digest("base64url");
}

function isSameOriginPost(request: Request, expectedOrigin: string): boolean {
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  try {
    const expectedHost = new URL(expectedOrigin).host.toLowerCase();
    if (originHeader) {
      return new URL(originHeader).host.toLowerCase() === expectedHost;
    }
    if (refererHeader) {
      return new URL(refererHeader).host.toLowerCase() === expectedHost;
    }
  } catch {
    return false;
  }
  return false;
}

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

async function resolveAuthenticatedRedirect(
  supabase: ReturnType<typeof createServerClient<Database>>,
  safeNext: string | null
): Promise<
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly errorCode: string }
> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, errorCode: "session_missing" };
  }

  let { data: profile } = await supabase
    .from("profiles")
    .select("id, role, school_id, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const rawMeta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      (typeof rawMeta.full_name === "string" && rawMeta.full_name.trim()) ||
      (typeof rawMeta.name === "string" && rawMeta.name.trim()) ||
      user.email?.split("@")[0]?.trim() ||
      "طالب جديد";

    const avatarUrl =
      typeof rawMeta.avatar_url === "string"
        ? rawMeta.avatar_url
        : typeof rawMeta.picture === "string"
          ? rawMeta.picture
          : null;

    await supabase.from("profiles").insert({
      id: user.id,
      school_id: null,
      role: "student",
      full_name: rawName.slice(0, 120),
      email: user.email ?? null,
      avatar_url: avatarUrl,
      is_active: true,
    });

    const { data: created } = await supabase
      .from("profiles")
      .select("id, role, school_id, email, is_active")
      .eq("id", user.id)
      .maybeSingle();
    profile = created;
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { ok: false, errorCode: "account_inactive" };
  }

  const isSuperAdmin = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? user.email,
  });

  if (safeNext) {
    if (!safeNext.startsWith("/super-admin") || isSuperAdmin) {
      return { ok: true, path: safeNext };
    }
  }

  if (isSuperAdmin) {
    return { ok: true, path: "/super-admin" };
  }

  if (profile.role === "teacher") {
    return { ok: true, path: "/teacher" };
  }

  if (!profile.school_id) {
    return { ok: true, path: "/settings?setup=1" };
  }

  const { data: school } = await supabase
    .from("schools")
    .select("slug")
    .eq("id", profile.school_id)
    .maybeSingle();

  if (!school) {
    return { ok: true, path: "/settings?setup=1" };
  }

  if (profile.role === "school_admin") {
    return { ok: true, path: `/s/${school.slug}/admin` };
  }

  const { data: enrollment } = await supabase
    .from("student_enrollments")
    .select("id")
    .eq("student_id", user.id)
    .eq("school_id", profile.school_id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  return {
    ok: true,
    path: enrollment ? `/s/${school.slug}/student` : "/settings?setup=1",
  };
}

/**
 * GET: Direct OAuth authorization code callback displaying modarrag.vercel.app on Google consent.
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

  const expectedSig = signStatePayload(payloadB64);
  const sigBuf = Buffer.from(providedSig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const parsedCookies = parseCookiesHeader(request.headers.get("cookie") || "");
  const cookieNonce = parsedCookies.find((c) => c.name === OAUTH_STATE_COOKIE)?.value;

  let safeNext: string | null = null;
  try {
    const parsedState = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { nonce?: string; next?: string | null; iat?: number };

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
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=oauth_config", origin));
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
      return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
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
      return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
    }

    const routeResult = await resolveAuthenticatedRedirect(supabase, safeNext);
    const targetUrl = routeResult.ok
      ? new URL(routeResult.path, origin)
      : new URL(`/login?error=${routeResult.errorCode}`, origin);

    const response = NextResponse.redirect(targetUrl);
    for (const item of pendingCookies) {
      response.cookies.set(item.name, item.value, item.options);
    }
    response.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }
}

/**
 * POST: Direct Google Identity Services (GIS) popup credential verification using
 * signInWithIdToken (zero Supabase domain on Google prompt and zero client secret required).
 */
export async function POST(request: Request) {
  try {
    const expectedOrigin = resolveServerRequestOrigin(request);
    if (!isSameOriginPost(request, expectedOrigin)) {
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

    const body = (await request.json()) as { idToken?: string; next?: string };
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

    const routeResult = await resolveAuthenticatedRedirect(supabase, safeNext);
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

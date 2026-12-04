import { NextResponse } from "next/server";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";

/**
 * Handles OAuth and Email verification callbacks, syncs profile records idempotently,
 * and routes super_admin -> /super-admin, teachers -> /teacher, school_admin -> /s/[slug]/admin,
 * and students -> their Baccalaureate school portal or /settings?setup=1.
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

  const safeNext =
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    !nextParam.startsWith("/onboarding")
      ? nextParam
      : null;

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", origin));
  }

  const supabase = await createSupabaseServerClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login?error=session_missing", origin));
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

    const { data: createdProfile } = await supabase
      .from("profiles")
      .select("id, role, school_id, email, is_active")
      .eq("id", user.id)
      .maybeSingle();

    profile = createdProfile;
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=account_inactive", origin));
  }

  const isSuper = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? user.email,
  });

  if (safeNext && !safeNext.startsWith("/login")) {
    if (!safeNext.startsWith("/super-admin") || isSuper) {
      return NextResponse.redirect(new URL(safeNext, origin));
    }
  }

  if (isSuper) {
    return NextResponse.redirect(new URL("/super-admin", origin));
  }

  if (profile.role === "teacher") {
    return NextResponse.redirect(new URL("/teacher", origin));
  }

  if (!profile.school_id) {
    return NextResponse.redirect(new URL("/settings?setup=1", origin));
  }

  const { data: school } = await supabase
    .from("schools")
    .select("slug")
    .eq("id", profile.school_id)
    .maybeSingle();

  const schoolSlug = school?.slug;
  if (!schoolSlug) {
    return NextResponse.redirect(new URL("/settings?setup=1", origin));
  }

  if (profile.role === "school_admin") {
    return NextResponse.redirect(new URL(`/s/${schoolSlug}/admin`, origin));
  }

  const { data: enrollment } = await supabase
    .from("student_enrollments")
    .select("id")
    .eq("student_id", profile.id)
    .eq("school_id", profile.school_id)
    .eq("is_active", true)
    .maybeSingle();

  if (!enrollment) {
    return NextResponse.redirect(new URL("/settings?setup=1", origin));
  }

  return NextResponse.redirect(new URL(`/s/${schoolSlug}/student`, origin));
}

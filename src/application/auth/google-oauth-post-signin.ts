import type { SupabaseClient } from "@supabase/supabase-js";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { createSupabaseAdminClient } from "@/infrastructure/supabase/server";
import type { Database } from "@/infrastructure/supabase/database.types";

export type OAuthRoleIntent = "student" | "teacher";

export function resolveOAuthRoleIntent(
  rawRole: string | null | undefined,
  safeNext: string | null | undefined
): OAuthRoleIntent {
  if (rawRole === "teacher") {
    return "teacher";
  }
  if (safeNext && (safeNext === "/teacher" || safeNext.startsWith("/teacher/"))) {
    return "teacher";
  }
  return "student";
}

export type OAuthPostSignInResult =
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly errorCode: string };

/**
 * Shared post-Google-OAuth profile resolver used by /api/auth/google-callback (GET & POST)
 * and /auth/callback.
 *
 * Key guarantees:
 * - Existing teachers (email/password or Google) keep their teacher role and land directly on /teacher.
 * - New users or un-enrolled student shells signing in with Google via the Teacher portal
 *   (`roleIntent === "teacher"`) are seamlessly converted via `convert_student_to_teacher`
 *   (strictly `pending` approval, never auto-approved) so they never hit a registration loop.
 * - Existing enrolled students attempting to enter /teacher are routed to /teacher where a
 *   1-click self-conversion button is shown instead of a dead-end "create account" prompt.
 */
export async function resolveAuthenticatedOAuthRedirect(
  supabase: SupabaseClient<Database>,
  options: {
    readonly safeNext: string | null;
    readonly roleIntent: OAuthRoleIntent;
  }
): Promise<OAuthPostSignInResult> {
  const { safeNext, roleIntent } = options;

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
      (roleIntent === "teacher" ? "معلم جديد" : "طالب جديد");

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

  // Auto-convert brand-new or un-enrolled Google student accounts when signing in from Teacher Portal
  if (roleIntent === "teacher" && profile.role === "student") {
    const [{ data: activeEnrollment }, { data: activeBooking }] = await Promise.all([
      supabase
        .from("student_enrollments")
        .select("id")
        .eq("student_id", user.id)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("bookings")
        .select("id")
        .eq("student_id", user.id)
        .in("status", ["confirmed", "waitlisted", "checked_in"])
        .limit(1)
        .maybeSingle(),
    ]);

    if (!activeEnrollment && !activeBooking) {
      const { data: rpcRes } = await supabase.rpc("convert_student_to_teacher", {
        p_specialty_ar: null,
        p_qualifications_ar: null,
        p_experience_years: 0,
      });

      if (rpcRes?.ok) {
        await supabase.auth
          .updateUser({ data: { role_intent: "teacher" } })
          .catch(() => null);

        const supabaseAdmin = createSupabaseAdminClient();
        if (supabaseAdmin) {
          const existingAppMeta =
            (user.app_metadata as Record<string, unknown> | undefined) ?? {};
          await supabaseAdmin.auth.admin
            .updateUserById(user.id, {
              app_metadata: {
                ...existingAppMeta,
                app_role: "teacher",
                school_id: null,
              },
            })
            .catch(() => null);
        }

        profile = {
          ...profile,
          role: "teacher",
          school_id: null,
        };
      }
    }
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

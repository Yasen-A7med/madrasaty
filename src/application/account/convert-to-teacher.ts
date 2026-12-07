"use server";

import { revalidatePath } from "next/cache";
import {
  canConvertAccountToTeacher,
  convertToTeacherSchema,
  type ConvertToTeacherInput,
} from "@/domain/account/role-conversion";
import { err, ok, type ActionResult } from "@/domain/common/result";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

export interface ConvertStudentToTeacherResult {
  readonly teacherCode: string;
  readonly cancelledBookingsCount: number;
  readonly redirectTo: "/teacher";
}

/**
 * Self-service conversion for an authenticated student who accidentally registered
 * with the wrong role and wants to switch their account to a teacher account.
 *
 * Security guarantees:
 * - Only active `student` accounts may convert; admins/super_admins are rejected.
 * - Executes via atomic SECURITY DEFINER RPC (`convert_student_to_teacher`) which
 *   cancels upcoming student bookings, deactivates student enrollments, updates
 *   `profiles.role` to `teacher` with `school_id = NULL`, provisions `teacher_profiles`
 *   in `pending` status (never auto-approved), and appends an `audit_logs` entry.
 * - Syncs Supabase Auth `user_metadata` and `app_metadata` cleanly.
 */
export async function convertStudentToTeacherAction(
  rawInput: ConvertToTeacherInput = {}
): Promise<ActionResult<ConvertStudentToTeacherResult>> {
  const parsed = convertToTeacherSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى مراجعة البيانات المدخلة."
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const rl = await checkRateLimit(`account:convert-teacher:${user.id}`, {
    limit: 3,
    windowMs: 600_000,
  });
  if (!rl.allowed) {
    return err(
      "RATE_LIMITED",
      "محاولات متكررة لتحويل الحساب. يرجى الانتظار قليلاً."
    );
  }

  const supabase = await createSupabaseServerClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, role, is_active, school_id, schools!profiles_school_id_fkey ( slug )"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل حالياً.");
  }

  if (!canConvertAccountToTeacher(profile.role)) {
    return err(
      "FORBIDDEN",
      profile.role === "teacher"
        ? "حسابك مسجّل بالفعل كمعلم."
        : "لا يمكن تحويل هذا النوع من الحسابات إلى حساب معلم."
    );
  }

  const prevSchoolRel = profile.schools as unknown as { slug: string } | null;
  const input = parsed.data;

  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "convert_student_to_teacher",
    {
      p_specialty_ar: input.specialtyAr?.trim() || null,
      p_qualifications_ar: input.qualificationsAr?.trim() || null,
      p_experience_years: input.experienceYears ?? 0,
    }
  );

  if (rpcErr || !rpcRes) {
    return err(
      "INTERNAL_ERROR",
      rpcErr?.message ?? "تعذر تحويل الحساب إلى حساب معلم."
    );
  }

  if (!rpcRes.ok) {
    return err("FORBIDDEN", rpcRes.message_ar);
  }

  // Sync Supabase Auth user_metadata and app_metadata so claims & sessions match the new role
  await supabase.auth.updateUser({
    data: {
      role_intent: "teacher",
      ...(input.specialtyAr?.trim()
        ? { specialty_ar: input.specialtyAr.trim() }
        : {}),
    },
  });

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

  revalidatePath("/");
  revalidatePath("/settings");
  revalidatePath("/teacher");
  revalidatePath("/lectures");
  if (prevSchoolRel?.slug) {
    revalidatePath(`/s/${prevSchoolRel.slug}/student`);
    revalidatePath(`/s/${prevSchoolRel.slug}/student/schedule`);
  }

  return ok({
    teacherCode: rpcRes.teacher_code,
    cancelledBookingsCount: rpcRes.cancelled_bookings_count,
    redirectTo: "/teacher",
  });
}

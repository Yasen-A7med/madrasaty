"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { listK12RegistrationCatalog, type K12SchoolCatalogItem } from "@/application/account/k12-catalog";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { getAuthenticatedUser } from "@/infrastructure/supabase/server";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";

export interface AccountSettingsData {
  readonly userId: string;
  readonly email: string;
  readonly role: UserRole;
  readonly fullName: string;
  readonly phone: string | null;
  readonly schoolId: string | null;
  readonly schoolSlug: string | null;
  readonly schoolNameAr: string | null;
  readonly gradeId: string | null;
  readonly trackId: string | null;
  readonly selectedElectiveSubjectId: string | null;
  readonly teacherProfile: {
    readonly teacherCode: string;
    readonly specialtyAr: string;
    readonly qualificationsAr: string | null;
    readonly experienceYears: number;
    readonly bioAr: string | null;
    readonly whatsappPhone: string | null;
    readonly teachingSubjects: readonly string[];
    readonly teachingGrades: readonly string[];
  } | null;
  readonly schoolsCatalog: readonly K12SchoolCatalogItem[];
}

const updateAccountSchema = z.object({
  fullName: z.string().trim().min(3, "الاسم الكامل لا يقل عن ٣ أحرف").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^01[0125][0-9]{8}$/, "رقم الهاتف المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01")
    .nullable()
    .optional(),
  schoolId: z.string().uuid().optional().nullable(),
  gradeId: z.string().uuid().optional().nullable(),
  trackId: z.string().uuid().optional().nullable(),
  selectedElectiveSubjectId: z.string().uuid().optional().nullable(),
  specialtyAr: z.string().trim().min(2).max(120).optional().nullable(),
  qualificationsAr: z.string().trim().max(240).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(50).optional(),
  bioAr: z.string().trim().max(400).optional().nullable(),
  whatsappPhone: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^01[0125][0-9]{8}$/.test(v),
      "رقم الواتساب المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01"
    )
    .optional()
    .nullable(),
  teachingSubjects: z.array(z.string().trim().min(2).max(120)).max(12).optional(),
  teachingGrades: z.array(z.string().trim().min(2).max(40)).max(15).optional(),
});

const updatePasswordSchema = z
  .object({
    newPassword: z.string().min(8, "كلمة المرور الجديدة يجب أن لا تقل عن ٨ أحرف").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "كلمتا المرور غير متطابقتين.",
    path: ["confirmPassword"],
  });

/**
 * Loads current authenticated user's profile, K-12 enrollment/grade/track, or teacher profile for /settings.
 */
export async function getAccountSettingsData(): Promise<ActionResult<AccountSettingsData>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول لإدارة إعدادات حسابك.");
  }

  const { createSupabaseServerClient } = await import("@/infrastructure/supabase/server");
  const supabase = await createSupabaseServerClient();

  const [{ data: profile }, schoolsCatalog] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, role, full_name, phone, email, school_id, is_active, schools!profiles_school_id_fkey ( slug, name_ar )"
      )
      .eq("id", user.id)
      .maybeSingle(),
    listK12RegistrationCatalog(),
  ]);

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل حالياً.");
  }

  let gradeId: string | null = null;
  let trackId: string | null = null;
  let selectedElectiveSubjectId: string | null = null;

  if (profile.role === "student") {
    const { data: enrollment } = await supabase
      .from("student_enrollments")
      .select("grade_id, track_id, selected_elective_subject_id")
      .eq("student_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    gradeId = enrollment?.grade_id ?? null;
    trackId = enrollment?.track_id ?? null;
    selectedElectiveSubjectId = enrollment?.selected_elective_subject_id ?? null;
  }

  let teacherProfile: AccountSettingsData["teacherProfile"] = null;
  if (profile.role === "teacher") {
    const { data: tp } = await supabase
      .from("teacher_profiles")
      .select(
        "teacher_code, specialty_ar, qualifications_ar, experience_years, bio_ar, whatsapp_phone, teaching_subjects, teaching_grades"
      )
      .eq("id", user.id)
      .maybeSingle();

    if (tp) {
      teacherProfile = {
        teacherCode: tp.teacher_code,
        specialtyAr: tp.specialty_ar,
        qualificationsAr: tp.qualifications_ar,
        experienceYears: tp.experience_years,
        bioAr: tp.bio_ar,
        whatsappPhone: tp.whatsapp_phone,
        teachingSubjects: tp.teaching_subjects ?? [],
        teachingGrades: tp.teaching_grades ?? [],
      };
    }
  }

  const schoolRel = profile.schools as unknown as {
    slug: string;
    name_ar: string;
  } | null;

  return ok({
    userId: user.id,
    email: profile.email ?? user.email ?? "",
    role: profile.role,
    fullName: profile.full_name,
    phone: profile.phone,
    schoolId: profile.school_id,
    schoolSlug: schoolRel?.slug ?? null,
    schoolNameAr: schoolRel?.name_ar ?? null,
    gradeId,
    trackId,
    selectedElectiveSubjectId,
    teacherProfile,
    schoolsCatalog,
  });
}

/**
 * Persists user's full name, phone, student K-12 grade/track/school, or teacher bio fields.
 */
export async function updateAccountSettingsAction(
  rawInput: z.infer<typeof updateAccountSchema>
): Promise<ActionResult<{ readonly schoolSlug: string | null }>> {
  const parsed = updateAccountSchema.safeParse(rawInput);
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

  const { createSupabaseServerClient } = await import("@/infrastructure/supabase/server");
  const supabase = await createSupabaseServerClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, school_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return err("NOT_FOUND", "تعذر العثور على الملف الشخصي.");
  }

  const input = parsed.data;

  if (profile.role === "student") {
    const targetSchoolId = input.schoolId ?? profile.school_id;
    if (!targetSchoolId || (!input.gradeId && !input.trackId)) {
      return err(
        "VALIDATION_ERROR",
        "يرجى اختيار المدرسة والصف الدراسي."
      );
    }

    let resolvedGradeId = input.gradeId ?? null;
    if (!resolvedGradeId && input.trackId) {
      const { data: tr } = await supabase
        .from("academic_tracks")
        .select("grade_id")
        .eq("id", input.trackId)
        .eq("school_id", targetSchoolId)
        .eq("is_active", true)
        .maybeSingle();
      resolvedGradeId = tr?.grade_id ?? null;
    }

    if (!resolvedGradeId) {
      return err("VALIDATION_ERROR", "الصف الدراسي المختار غير متاح في هذه المدرسة.");
    }

    let resolvedTrackId = input.trackId ?? null;
    if (!resolvedTrackId) {
      const { data: defTrack } = await supabase
        .from("academic_tracks")
        .select("id")
        .eq("school_id", targetSchoolId)
        .eq("grade_id", resolvedGradeId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(1)
        .maybeSingle();
      resolvedTrackId = defTrack?.id ?? null;
    }

    if (!resolvedTrackId) {
      return err("VALIDATION_ERROR", "الشعبة أو المسار غير متاح لهذا الصف.");
    }

    const { data: rpcRes, error: rpcErr } = await supabase.rpc(
      "complete_student_onboarding",
      {
        p_school_id: targetSchoolId,
        p_full_name: input.fullName,
        p_phone: input.phone ?? null,
        p_grade_id: resolvedGradeId,
        p_track_id: resolvedTrackId,
        p_selected_elective_subject_id: input.selectedElectiveSubjectId ?? null,
      }
    );

    if (rpcErr || !rpcRes) {
      return err(
        "VALIDATION_ERROR",
        rpcErr?.message ?? "تعذر حفظ بيانات الطالب والصف الدراسي."
      );
    }

    if (!rpcRes.ok) {
      return err("VALIDATION_ERROR", rpcRes.message_ar);
    }

    await supabase.auth.updateUser({
      data: {
        full_name: input.fullName,
        phone: input.phone ?? null,
      },
    });

    const { data: school } = await supabase
      .from("schools")
      .select("slug")
      .eq("id", targetSchoolId)
      .maybeSingle();

    revalidatePath("/settings");
    if (school?.slug) {
      revalidatePath(`/s/${school.slug}/student`);
    }

    return ok({ schoolSlug: school?.slug ?? null });
  }

  const { error: updateErr } = await supabase
    .from("profiles")
    .update({
      full_name: input.fullName,
      phone: input.phone ?? null,
    })
    .eq("id", user.id);

  if (updateErr) {
    return err("INTERNAL_ERROR", updateErr.message || "تعذر تحديث بيانات الحساب.");
  }

  if (profile.role === "teacher") {
    const nextSubjects = input.teachingSubjects
      ? Array.from(new Set(input.teachingSubjects.map((s) => s.trim()).filter(Boolean)))
      : undefined;
    const resolvedSpecialty =
      input.specialtyAr?.trim() || nextSubjects?.[0] || undefined;

    await supabase
      .from("teacher_profiles")
      .update({
        ...(resolvedSpecialty ? { specialty_ar: resolvedSpecialty } : {}),
        ...(input.qualificationsAr !== undefined
          ? { qualifications_ar: input.qualificationsAr ?? null }
          : {}),
        ...(input.experienceYears !== undefined
          ? { experience_years: input.experienceYears }
          : {}),
        ...(input.bioAr !== undefined ? { bio_ar: input.bioAr ?? null } : {}),
        ...(input.whatsappPhone !== undefined
          ? { whatsapp_phone: input.whatsappPhone || null }
          : {}),
        ...(nextSubjects ? { teaching_subjects: nextSubjects } : {}),
        ...(input.teachingGrades
          ? { teaching_grades: Array.from(new Set(input.teachingGrades)) }
          : {}),
      })
      .eq("id", user.id);
  }

  await supabase.auth.updateUser({
    data: {
      full_name: input.fullName,
      phone: input.phone ?? null,
    },
  });

  revalidatePath("/settings");
  revalidatePath("/teacher");
  revalidatePath("/teachers");

  return ok({ schoolSlug: null });
}

/**
 * Updates or sets the user's password in Supabase Auth.
 */
export async function updateAccountPasswordAction(
  rawInput: z.infer<typeof updatePasswordSchema>
): Promise<ActionResult<{ readonly updated: true }>> {
  const parsed = updatePasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "كلمة المرور غير مطابقة."
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const rl = await checkRateLimit(`auth:pw-update:${user.id}`, {
    limit: 5,
    windowMs: 300_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات متكررة لتحديث كلمة المرور. يرجى الانتظار قليلاً.");
  }

  if (/^\d+$/.test(parsed.data.newPassword)) {
    return err("VALIDATION_ERROR", "يرجى اختيار كلمة مرور تحتوي على حروف وأرقام لزيادة الأمان.");
  }

  const leakedCheck = await checkLeakedPassword(parsed.data.newPassword);
  if (leakedCheck.compromised) {
    return err(
      "VALIDATION_ERROR",
      "كلمة المرور هذه ظهرت في تسريبات بيانات سابقة. يرجى اختيار كلمة مرور أقوى وأكثر تفرداً."
    );
  }

  const { createSupabaseServerClient } = await import("@/infrastructure/supabase/server");
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    return err("VALIDATION_ERROR", error.message || "تعذر تحديث كلمة المرور.");
  }

  return ok({ updated: true });
}

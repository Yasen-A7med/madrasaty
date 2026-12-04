"use server";

import { revalidatePath, unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { err, ok, type ActionResult } from "@/domain/common/result";
import { GRADE_CODES } from "@/domain/academic/schemas";
import type { Database, UserRole } from "@/infrastructure/supabase/database.types";
import { getAuthenticatedUser } from "@/infrastructure/supabase/server";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getPublicEnv } from "@/lib/env";

export interface AccountTrackElectiveItem {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly electiveGroupCode: string | null;
}

export interface AccountSchoolCatalogItem {
  readonly id: string;
  readonly slug: string;
  readonly nameAr: string;
  readonly governorate: string;
  readonly baccGradeId: string;
  readonly tracks: readonly {
    readonly id: string;
    readonly code: string;
    readonly nameAr: string;
    readonly electives: readonly AccountTrackElectiveItem[];
  }[];
}

export interface AccountSettingsData {
  readonly userId: string;
  readonly email: string;
  readonly role: UserRole;
  readonly fullName: string;
  readonly phone: string | null;
  readonly schoolId: string | null;
  readonly schoolSlug: string | null;
  readonly schoolNameAr: string | null;
  readonly trackId: string | null;
  readonly selectedElectiveSubjectId: string | null;
  readonly teacherProfile: {
    readonly teacherCode: string;
    readonly specialtyAr: string;
    readonly qualificationsAr: string | null;
    readonly experienceYears: number;
  } | null;
  readonly schoolsCatalog: readonly AccountSchoolCatalogItem[];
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
  trackId: z.string().uuid().optional().nullable(),
  selectedElectiveSubjectId: z.string().uuid().optional().nullable(),
  specialtyAr: z.string().trim().min(2).max(120).optional().nullable(),
  qualificationsAr: z.string().trim().max(240).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(50).optional(),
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

const fetchBaccalaureateRegistrationCatalogCached = unstable_cache(
  async (): Promise<readonly AccountSchoolCatalogItem[]> => {
    const env = getPublicEnv();
    const supabase = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const [schoolsRes, gradesRes, tracksRes, tsRes] = await Promise.all([
      supabase
        .from("schools")
        .select("id, slug, name_ar, governorate")
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("academic_grades")
        .select("id, school_id, code")
        .eq("code", GRADE_CODES.SEC_2_BACC)
        .eq("is_active", true),
      supabase
        .from("academic_tracks")
        .select("id, school_id, grade_id, code, name_ar, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("track_subjects")
        .select(
          "track_id, subject_id, elective_group_code, subjects!track_subjects_subject_id_fkey ( id, code, name_ar, subject_type, elective_group_code, is_active )"
        ),
    ]);

    const gradeBySchool = new Map<string, string>();
    for (const g of gradesRes.data ?? []) {
      gradeBySchool.set(g.school_id, g.id);
    }

    const electivesByTrack = new Map<string, AccountTrackElectiveItem[]>();
    for (const row of tsRes.data ?? []) {
      const subj = row.subjects as unknown as {
        id: string;
        code: string;
        name_ar: string;
        subject_type: string;
        elective_group_code: string | null;
        is_active: boolean;
      } | null;
      if (!subj || !subj.is_active || subj.subject_type !== "track_elective") {
        continue;
      }
      const list = electivesByTrack.get(row.track_id) ?? [];
      list.push({
        id: subj.id,
        code: subj.code,
        nameAr: subj.name_ar,
        electiveGroupCode: subj.elective_group_code ?? row.elective_group_code ?? null,
      });
      electivesByTrack.set(row.track_id, list);
    }

    const results: AccountSchoolCatalogItem[] = [];
    for (const school of schoolsRes.data ?? []) {
      const baccGradeId = gradeBySchool.get(school.id);
      if (!baccGradeId) continue;

      const schoolTracks = (tracksRes.data ?? [])
        .filter((t) => t.school_id === school.id && t.grade_id === baccGradeId)
        .map((t) => ({
          id: t.id,
          code: t.code,
          nameAr: t.name_ar,
          electives: electivesByTrack.get(t.id) ?? [],
        }));

      if (schoolTracks.length === 0) continue;

      results.push({
        id: school.id,
        slug: school.slug,
        nameAr: school.name_ar,
        governorate: school.governorate,
        baccGradeId,
        tracks: schoolTracks,
      });
    }

    return results;
  },
  ["bacc-registration-catalog"],
  {
    revalidate: 120,
    tags: ["catalog", "schools", "academic_tracks", "subjects", "track_subjects"],
  }
);

/**
 * Loads all active SEC_2_BACC schools, tracks, and single specialized elective options
 * for student registration and Account Settings without exposing non-Baccalaureate grades.
 */
export async function listBaccalaureateRegistrationCatalog(): Promise<
  readonly AccountSchoolCatalogItem[]
> {
  return fetchBaccalaureateRegistrationCatalogCached();
}

/**
 * Loads current authenticated user's profile, enrollment/track, or teacher profile for /settings.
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
    listBaccalaureateRegistrationCatalog(),
  ]);

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل حالياً.");
  }

  let trackId: string | null = null;
  let selectedElectiveSubjectId: string | null = null;

  if (profile.role === "student") {
    const { data: enrollment } = await supabase
      .from("student_enrollments")
      .select("track_id, selected_elective_subject_id")
      .eq("student_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    trackId = enrollment?.track_id ?? null;
    selectedElectiveSubjectId = enrollment?.selected_elective_subject_id ?? null;
  }

  let teacherProfile: AccountSettingsData["teacherProfile"] = null;
  if (profile.role === "teacher") {
    const { data: tp } = await supabase
      .from("teacher_profiles")
      .select("teacher_code, specialty_ar, qualifications_ar, experience_years")
      .eq("id", user.id)
      .maybeSingle();

    if (tp) {
      teacherProfile = {
        teacherCode: tp.teacher_code,
        specialtyAr: tp.specialty_ar,
        qualificationsAr: tp.qualifications_ar,
        experienceYears: tp.experience_years,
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
    trackId,
    selectedElectiveSubjectId,
    teacherProfile,
    schoolsCatalog,
  });
}

/**
 * Persists user's full name, phone, student Baccalaureate track / school, or teacher bio fields.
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
    if (!targetSchoolId || !input.trackId) {
      return err(
        "VALIDATION_ERROR",
        "يرجى اختيار المدرسة والمسار الدراسي للثانوية العامة البكالوريا."
      );
    }

    const { data: gradeRow } = await supabase
      .from("academic_grades")
      .select("id")
      .eq("school_id", targetSchoolId)
      .eq("code", GRADE_CODES.SEC_2_BACC)
      .eq("is_active", true)
      .maybeSingle();

    if (!gradeRow) {
      return err("VALIDATION_ERROR", "المدرسة المختارة لا تدعم الصف الثاني الثانوي بكالوريا حالياً.");
    }

    const { data: rpcRes, error: rpcErr } = await supabase.rpc(
      "complete_student_onboarding",
      {
        p_school_id: targetSchoolId,
        p_full_name: input.fullName,
        p_phone: input.phone ?? null,
        p_grade_id: gradeRow.id,
        p_track_id: input.trackId,
        p_selected_elective_subject_id: input.selectedElectiveSubjectId ?? null,
      }
    );

    if (rpcErr || !rpcRes) {
      return err(
        "VALIDATION_ERROR",
        rpcErr?.message ?? "تعذر حفظ بيانات الطالب والمسار."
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

  if (profile.role === "teacher" && input.specialtyAr) {
    await supabase
      .from("teacher_profiles")
      .update({
        specialty_ar: input.specialtyAr,
        qualifications_ar: input.qualificationsAr ?? null,
        experience_years: input.experienceYears ?? 0,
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

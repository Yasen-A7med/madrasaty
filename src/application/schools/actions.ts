"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import {
  EXCLUSIVE_SUPER_ADMIN_EMAIL,
  isVerifiedSuperAdmin,
} from "@/application/auth/guards";
import { GRADE_CODES } from "@/domain/academic/schemas";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type { TenantType, UserRole } from "@/infrastructure/supabase/database.types";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

const createSchoolSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "المعرّف قصير جداً")
    .max(80)
    .regex(/^[a-z0-9-]+$/, "يُسمح فقط بالحروف الإنجليزية الصغيرة والأرقام والشرطة (-)"),
  nameAr: z.string().trim().min(3, "اسم المدرسة بالعربية مطلوب").max(120),
  nameEn: z.string().trim().min(3, "الاسم بالإنجليزية مطلوب").max(120),
  governorate: z.string().trim().min(2, "المحافظة مطلوبة").max(80),
  directorate: z.string().trim().min(2, "الإدارة التعليمية مطلوبة").max(80),
  tenantType: z.enum(["school", "center"]).default("school"),
  brandColorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default("#0A1F44"),
  defaultBufferMinutes: z.coerce.number().int().min(0).max(60).default(15),
});

const toggleSchoolSchema = z.object({
  schoolId: z.string().uuid(),
  isActive: z.boolean(),
});

const updateUserRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["student", "teacher", "school_admin"]),
  schoolId: z.string().uuid().nullable(),
  isActive: z.boolean(),
  specialtyAr: z.string().trim().max(120).nullable().optional(),
  trackId: z.string().uuid().nullable().optional(),
  selectedElectiveSubjectId: z.string().uuid().nullable().optional(),
});

const deleteUserSchema = z.object({
  userId: z.string().uuid(),
});

const getAuditLogsSchema = z.object({
  schoolId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(200).default(60),
  action: z.string().trim().optional(),
});

async function requireSuperAdmin() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      ok: false as const,
      error: err("UNAUTHORIZED", "يرجى تسجيل الدخول بحساب المشرف العام أولاً."),
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, email, full_name, is_active")
    .eq("id", user.id)
    .maybeSingle();

  const isSuper = isVerifiedSuperAdmin({
    role: profile?.role,
    is_active: profile?.is_active,
    email: profile?.email ?? user.email,
  });

  if (!isSuper) {
    return {
      ok: false as const,
      error: err("FORBIDDEN", "هذه اللوحة مخصصة حصرياً للمشرف العام (Super Admin)."),
    };
  }

  return { ok: true as const, userId: user.id, supabase, fullName: profile?.full_name ?? "Super Admin" };
}

export interface SuperAdminSchoolSummary {
  readonly id: string;
  readonly slug: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly governorate: string;
  readonly directorate: string;
  readonly tenantType: TenantType;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface SuperAdminConsoleData {
  readonly schools: readonly SuperAdminSchoolSummary[];
  readonly kpis: {
    readonly totalSchools: number;
    readonly activeSchools: number;
    readonly totalStudents: number;
    readonly totalTeachers: number;
    readonly pendingTeachersCount: number;
    readonly activeSessionsCount: number;
    readonly totalLecturesCount: number;
    readonly totalBookingsToday: number;
  };
}

export async function getSuperAdminConsoleData(): Promise<ActionResult<SuperAdminConsoleData>> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase } = gate;

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const [
    schoolsRes,
    studentsRes,
    teachersRes,
    pendingRes,
    sessionsRes,
    lecturesRes,
    bookingsTodayRes,
  ] = await Promise.all([
    supabase
      .from("schools")
      .select("id, slug, name_ar, name_en, governorate, directorate, tenant_type, is_active, created_at")
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student")
      .eq("is_active", true),
    supabase
      .from("teacher_profiles")
      .select("id", { count: "exact", head: true })
      .eq("is_approved", true),
    supabase
      .from("teacher_school_memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("sessions")
      .select("id", { count: "exact", head: true })
      .in("status", ["scheduled", "full", "ongoing"]),
    supabase
      .from("lectures")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .gte("booked_at", todayStart.toISOString()),
  ]);

  if (schoolsRes.error) {
    return err("INTERNAL_ERROR", schoolsRes.error.message);
  }

  const schools: SuperAdminSchoolSummary[] = (schoolsRes.data ?? []).map((s) => ({
    id: s.id,
    slug: s.slug,
    nameAr: s.name_ar,
    nameEn: s.name_en,
    governorate: s.governorate,
    directorate: s.directorate,
    tenantType: s.tenant_type,
    isActive: s.is_active,
    createdAt: s.created_at,
  }));

  return ok({
    schools,
    kpis: {
      totalSchools: schools.length,
      activeSchools: schools.filter((s) => s.isActive).length,
      totalStudents: studentsRes.count ?? 0,
      totalTeachers: teachersRes.count ?? 0,
      pendingTeachersCount: pendingRes.count ?? 0,
      activeSessionsCount: sessionsRes.count ?? 0,
      totalLecturesCount: lecturesRes.count ?? 0,
      totalBookingsToday: bookingsTodayRes.count ?? 0,
    },
  });
}

/**
 * Creates a new School or Center tenant cleanly with 2nd Secondary Baccalaureate catalog & starter halls.
 */
export async function createSchoolTenantAction(
  rawInput: z.infer<typeof createSchoolSchema>
): Promise<ActionResult<{ readonly schoolId: string; readonly slug: string }>> {
  const parsed = createSchoolSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى مراجعة بيانات المدرسة."
    );
  }

  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase, userId } = gate;

  const input = parsed.data;
  const { data: existing } = await supabase
    .from("schools")
    .select("id")
    .eq("slug", input.slug.toLowerCase())
    .maybeSingle();

  if (existing) {
    return err("CONFLICT", "هذا المعرّف (Slug) مستخدم لمدرسة أخرى بالفعل.");
  }

  const { data: schoolRow, error: createErr } = await supabase
    .from("schools")
    .insert({
      slug: input.slug.toLowerCase(),
      name_ar: input.nameAr,
      name_en: input.nameEn,
      governorate: input.governorate,
      directorate: input.directorate,
      tenant_type: input.tenantType,
      brand_color_hex: input.brandColorHex,
      default_buffer_minutes: input.defaultBufferMinutes,
      is_active: true,
    })
    .select("id, slug")
    .single();

  if (createErr || !schoolRow) {
    return err("INTERNAL_ERROR", createErr?.message ?? "تعذر إنشاء المدرسة.");
  }

  // Provision Grade SEC_2_BACC + 4 Baccalaureate Tracks + Subjects + Starter Halls
  const { data: gradeRow } = await supabase
    .from("academic_grades")
    .insert({
      school_id: schoolRow.id,
      code: GRADE_CODES.SEC_2_BACC,
      name_ar: "الصف الثاني الثانوي (نظام البكالوريا)",
      name_en: "Grade 11 — 2nd Secondary Baccalaureate",
      sort_order: 1,
      is_active: true,
    })
    .select("id")
    .single();

  if (gradeRow) {
    const { data: tracks } = await supabase
      .from("academic_tracks")
      .insert([
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "ENG_TRACK", name_ar: "مسار الهندسة وعلوم الحاسب", name_en: "Engineering & Computer Science Track", color_hex: "#2563EB", icon_key: "cpu", sort_order: 1, is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "MED_TRACK", name_ar: "مسار الطب وعلوم الحياة", name_en: "Medicine & Life Sciences Track", color_hex: "#059669", icon_key: "microscope", sort_order: 2, is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "BUS_TRACK", name_ar: "مسار الأعمال", name_en: "Business Track", color_hex: "#D97706", icon_key: "briefcase", sort_order: 3, is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "ART_TRACK", name_ar: "مسار الآداب والفنون", name_en: "Arts & Humanities Track", color_hex: "#7C3AED", icon_key: "book-open", sort_order: 4, is_active: true },
      ])
      .select("id, code");

    const { data: subjects } = await supabase
      .from("subjects")
      .insert([
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "ARABIC_LANG", name_ar: "اللغة العربية", name_en: "Arabic Language", subject_type: "common", color_hex: "#1E3A8A", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "ENGLISH_LANG", name_ar: "اللغة الأجنبية الأولى", name_en: "First Foreign Language", subject_type: "common", color_hex: "#0284C7", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "HISTORY", name_ar: "التاريخ المصري", name_en: "Egyptian History", subject_type: "common", color_hex: "#B45309", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "FINANCIAL_LITERACY", name_ar: "الثقافة المالية", name_en: "Financial Literacy", subject_type: "common", elective_group_code: "NON_GRADED", color_hex: "#047857", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "PHYSICAL_EDUCATION", name_ar: "التربية الرياضية", name_en: "Physical Education", subject_type: "common", elective_group_code: "NON_GRADED", color_hex: "#0D9488", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "PROGRAMMING_CS", name_ar: "البرمجة والذكاء الاصطناعي", name_en: "Programming & AI", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#2563EB", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "CHEMISTRY", name_ar: "الكيمياء", name_en: "Chemistry", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#059669", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "MATHEMATICS", name_ar: "الرياضيات", name_en: "Mathematics", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#1D4ED8", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "PHYSICS", name_ar: "الفيزياء", name_en: "Physics", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#0F766E", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "BUSINESS_ADMIN", name_ar: "إدارة الأعمال", name_en: "Business Administration", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#D97706", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "ACCOUNTING", name_ar: "المحاسبة", name_en: "Accounting", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#B45309", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "PSYCHOLOGY", name_ar: "علم النفس", name_en: "Psychology", subject_type: "track_elective", elective_group_code: "TRACK_SPEC", color_hex: "#7C3AED", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "SECOND_LANG_IT", name_ar: "اللغة الإيطالية", name_en: "Italian", subject_type: "track_elective", elective_group_code: "SECOND_LANG", color_hex: "#6D28D9", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "SECOND_LANG_FR", name_ar: "اللغة الفرنسية", name_en: "French", subject_type: "track_elective", elective_group_code: "SECOND_LANG", color_hex: "#4338CA", is_active: true },
        { school_id: schoolRow.id, grade_id: gradeRow.id, code: "SECOND_LANG_DE", name_ar: "اللغة الألمانية", name_en: "German", subject_type: "track_elective", elective_group_code: "SECOND_LANG", color_hex: "#3730A3", is_active: true },
      ])
      .select("id, code");

    if (tracks && subjects) {
      const trackByCode = new Map(tracks.map((t) => [t.code, t.id]));
      const subjByCode = new Map(subjects.map((s) => [s.code, s.id]));
      const pairs: Array<[string, string, string]> = [
        ["ENG_TRACK", "PROGRAMMING_CS", "TRACK_SPEC"],
        ["ENG_TRACK", "CHEMISTRY", "TRACK_SPEC"],
        ["MED_TRACK", "MATHEMATICS", "TRACK_SPEC"],
        ["MED_TRACK", "PHYSICS", "TRACK_SPEC"],
        ["BUS_TRACK", "BUSINESS_ADMIN", "TRACK_SPEC"],
        ["BUS_TRACK", "ACCOUNTING", "TRACK_SPEC"],
        ["ART_TRACK", "PSYCHOLOGY", "TRACK_SPEC"],
        ["ART_TRACK", "SECOND_LANG_IT", "SECOND_LANG"],
        ["ART_TRACK", "SECOND_LANG_FR", "SECOND_LANG"],
        ["ART_TRACK", "SECOND_LANG_DE", "SECOND_LANG"],
      ];
      const rows = pairs
        .map(([tc, sc, group]) => {
          const trackId = trackByCode.get(tc);
          const subjectId = subjByCode.get(sc);
          if (!trackId || !subjectId) return null;
          return {
            school_id: schoolRow.id,
            track_id: trackId,
            subject_id: subjectId,
            is_mandatory: false,
            elective_group_code: group,
          };
        })
        .filter((r): r is NonNullable<typeof r> => Boolean(r));
      if (rows.length > 0) {
        await supabase.from("track_subjects").insert(rows);
      }
    }
    revalidateTag("catalog", "max");
  }

  await supabase.from("halls").insert([
    { school_id: schoolRow.id, code: "HALL-1", name_ar: "مدرج ١", building_ar: "المبنى الرئيسي", floor_label_ar: "الدور الأول", max_capacity: 60, status: "active" },
    { school_id: schoolRow.id, code: "HALL-2", name_ar: "مدرج ٢", building_ar: "المبنى الرئيسي", floor_label_ar: "الدور الثاني", max_capacity: 45, status: "active" },
  ]);

  await supabase.from("audit_logs").insert({
    school_id: schoolRow.id,
    actor_id: userId,
    action: "school_created",
    entity_type: "school",
    entity_id: schoolRow.id,
    details: { slug: schoolRow.slug, name_ar: input.nameAr },
  });

  revalidatePath("/");
  revalidatePath("/super-admin");
  revalidatePath("/super-admin/schools");

  return ok({ schoolId: schoolRow.id, slug: schoolRow.slug });
}

export async function toggleSchoolStatusAction(
  rawInput: z.infer<typeof toggleSchoolSchema>
): Promise<ActionResult<{ readonly isActive: boolean }>> {
  const parsed = toggleSchoolSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "بيانات غير صالحة.");
  }

  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase, userId } = gate;

  const { error } = await supabase
    .from("schools")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.schoolId);

  if (error) {
    return err("INTERNAL_ERROR", error.message);
  }

  await supabase.from("audit_logs").insert({
    school_id: parsed.data.schoolId,
    actor_id: userId,
    action: parsed.data.isActive ? "school_activated" : "school_archived",
    entity_type: "school",
    entity_id: parsed.data.schoolId,
    details: { is_active: parsed.data.isActive },
  });

  revalidatePath("/");
  revalidatePath("/super-admin");
  revalidatePath("/super-admin/schools");

  return ok({ isActive: parsed.data.isActive });
}

export interface SuperAdminUserEntry {
  readonly id: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly role: UserRole;
  readonly schoolId: string | null;
  readonly schoolNameAr: string | null;
  readonly specialtyAr: string | null;
  readonly trackId: string | null;
  readonly selectedElectiveSubjectId: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface SuperAdminSchoolTrackOption {
  readonly id: string;
  readonly nameAr: string;
  readonly electives: readonly { readonly id: string; readonly nameAr: string }[];
}

export interface SuperAdminUsersBundle {
  readonly users: readonly SuperAdminUserEntry[];
  readonly schools: readonly {
    readonly id: string;
    readonly nameAr: string;
    readonly tracks: readonly SuperAdminSchoolTrackOption[];
  }[];
}

export async function getSuperAdminUsersData(): Promise<ActionResult<SuperAdminUsersBundle>> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase } = gate;

  const [usersRes, schoolsRes, gradesRes, tracksRes, tsRes, teacherProfilesRes, enrollmentsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, role, school_id, is_active, created_at, schools!profiles_school_id_fkey(name_ar)")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("schools")
        .select("id, name_ar")
        .order("name_ar"),
      supabase
        .from("academic_grades")
        .select("id, school_id")
        .eq("code", "SEC_2_BACC")
        .eq("is_active", true),
      supabase
        .from("academic_tracks")
        .select("id, school_id, grade_id, name_ar, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("track_subjects")
        .select("track_id, subjects!track_subjects_subject_id_fkey(id, name_ar, subject_type, is_active)"),
      supabase
        .from("teacher_profiles")
        .select("id, specialty_ar"),
      supabase
        .from("student_enrollments")
        .select("student_id, track_id, selected_elective_subject_id")
        .eq("is_active", true),
    ]);

  if (usersRes.error) {
    return err("INTERNAL_ERROR", usersRes.error.message);
  }

  const electivesByTrack = new Map<string, { id: string; nameAr: string }[]>();
  for (const row of tsRes.data ?? []) {
    const sub = row.subjects as unknown as {
      id: string;
      name_ar: string;
      subject_type: string;
      is_active: boolean;
    } | null;
    if (!sub || !sub.is_active || sub.subject_type !== "track_elective") continue;
    const list = electivesByTrack.get(row.track_id) ?? [];
    list.push({ id: sub.id, nameAr: sub.name_ar });
    electivesByTrack.set(row.track_id, list);
  }

  const sec2GradeIds = new Set((gradesRes.data ?? []).map((g) => g.id));
  const tracksBySchool = new Map<string, SuperAdminSchoolTrackOption[]>();
  for (const t of tracksRes.data ?? []) {
    if (sec2GradeIds.size > 0 && !sec2GradeIds.has(t.grade_id)) continue;
    const list = tracksBySchool.get(t.school_id) ?? [];
    list.push({
      id: t.id,
      nameAr: t.name_ar,
      electives: electivesByTrack.get(t.id) ?? [],
    });
    tracksBySchool.set(t.school_id, list);
  }

  const specialtyByTeacher = new Map(
    (teacherProfilesRes.data ?? []).map((tp) => [tp.id, tp.specialty_ar])
  );
  const enrollmentByStudent = new Map(
    (enrollmentsRes.data ?? []).map((en) => [
      en.student_id,
      { trackId: en.track_id, electiveId: en.selected_elective_subject_id },
    ])
  );

  const users: SuperAdminUserEntry[] = (usersRes.data ?? []).map((u) => {
    const schoolRel = u.schools as unknown as { name_ar: string } | null;
    const stuEnr = enrollmentByStudent.get(u.id);
    return {
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      schoolId: u.school_id,
      schoolNameAr: schoolRel?.name_ar ?? null,
      specialtyAr: specialtyByTeacher.get(u.id) ?? null,
      trackId: stuEnr?.trackId ?? null,
      selectedElectiveSubjectId: stuEnr?.electiveId ?? null,
      isActive: u.is_active,
      createdAt: u.created_at,
    };
  });

  return ok({
    users,
    schools: (schoolsRes.data ?? []).map((s) => ({
      id: s.id,
      nameAr: s.name_ar,
      tracks: tracksBySchool.get(s.id) ?? [],
    })),
  });
}

/**
 * Allows the exclusive platform Super Admin to update any user's role, school, or status.
 */
export async function updateUserAccountBySuperAdminAction(
  rawInput: z.infer<typeof updateUserRoleSchema>
): Promise<ActionResult<{ readonly updated: true }>> {
  const parsed = updateUserRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "البيانات المرسلة غير صالحة.");
  }

  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase } = gate;

  const { data: target } = await supabase
    .from("profiles")
    .select("id, email, role")
    .eq("id", parsed.data.userId)
    .maybeSingle();

  if (!target) {
    return err("NOT_FOUND", "الحساب غير موجود.");
  }

  if (
    target.email?.trim().toLowerCase() === EXCLUSIVE_SUPER_ADMIN_EMAIL ||
    target.role === "super_admin"
  ) {
    return err("FORBIDDEN", "لا يمكن تعديل دور المشرف العام الرئيسي.");
  }

  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "super_admin_update_user_role",
    {
      p_user_id: target.id,
      p_role: parsed.data.role,
      p_school_id: parsed.data.schoolId,
      p_is_active: parsed.data.isActive,
      p_specialty_ar: parsed.data.specialtyAr ?? null,
      p_track_id: parsed.data.trackId ?? null,
      p_selected_elective_subject_id: parsed.data.selectedElectiveSubjectId ?? null,
    }
  );

  if (rpcErr) {
    return err("INTERNAL_ERROR", rpcErr.message);
  }

  const rpcOutcome = rpcRes as
    | { readonly ok?: boolean; readonly code?: string; readonly message_ar?: string }
    | null;

  if (!rpcOutcome?.ok) {
    return err(
      rpcOutcome?.code === "forbidden" ? "FORBIDDEN" : "INTERNAL_ERROR",
      rpcOutcome?.message_ar ?? "تعذر تحديث بيانات الحساب."
    );
  }

  revalidatePath("/super-admin/users");
  revalidatePath("/super-admin");

  return ok({ updated: true });
}

/**
 * Permanently deletes a non-super-admin account from all public tables and auth.users.
 */
export async function deleteUserAccountBySuperAdminAction(
  rawInput: z.infer<typeof deleteUserSchema>
): Promise<ActionResult<{ readonly deleted: true }>> {
  const parsed = deleteUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "معرف الحساب غير صالح.");
  }

  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase } = gate;

  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "super_admin_delete_user",
    { p_user_id: parsed.data.userId }
  );

  if (rpcErr) {
    return err("INTERNAL_ERROR", rpcErr.message);
  }

  const rpcOutcome = rpcRes as
    | { readonly ok?: boolean; readonly code?: string; readonly message_ar?: string }
    | null;

  if (!rpcOutcome?.ok) {
    return err(
      rpcOutcome?.code === "forbidden" ? "FORBIDDEN" : "INTERNAL_ERROR",
      rpcOutcome?.message_ar ?? "تعذر حذف الحساب."
    );
  }

  revalidatePath("/super-admin/users");
  revalidatePath("/super-admin");

  return ok({ deleted: true });
}

export interface AuditLogEntry {
  readonly id: string;
  readonly schoolId: string | null;
  readonly schoolNameAr: string | null;
  readonly actorId: string | null;
  readonly actorNameAr: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly details: unknown;
  readonly createdAt: string;
}

export async function getAuditLogsAction(
  rawInput?: z.infer<typeof getAuditLogsSchema>
): Promise<ActionResult<{ readonly logs: readonly AuditLogEntry[] }>> {
  const parsed = getAuditLogsSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "معاملات الفحص غير صالحة.");
  }

  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.error;
  const { supabase } = gate;

  let query = supabase
    .from("audit_logs")
    .select("id, school_id, actor_id, action, entity_type, details, created_at")
    .order("created_at", { ascending: false })
    .limit(parsed.data.limit);

  if (parsed.data.schoolId) {
    query = query.eq("school_id", parsed.data.schoolId);
  }
  if (parsed.data.action) {
    query = query.ilike("action", `%${parsed.data.action}%`);
  }

  const { data: rawLogs, error } = await query;
  if (error) {
    return err("INTERNAL_ERROR", error.message);
  }

  const schoolIds = Array.from(
    new Set((rawLogs ?? []).map((l) => l.school_id).filter((id): id is string => Boolean(id)))
  );
  const actorIds = Array.from(
    new Set((rawLogs ?? []).map((l) => l.actor_id).filter((id): id is string => Boolean(id)))
  );

  const [schoolsRes, actorsRes] = await Promise.all([
    schoolIds.length > 0
      ? supabase.from("schools").select("id, name_ar").in("id", schoolIds)
      : Promise.resolve({ data: [] }),
    actorIds.length > 0
      ? supabase.from("profiles").select("id, full_name").in("id", actorIds)
      : Promise.resolve({ data: [] }),
  ]);

  const schoolMap = new Map((schoolsRes.data ?? []).map((s) => [s.id, s.name_ar]));
  const actorMap = new Map((actorsRes.data ?? []).map((a) => [a.id, a.full_name]));

  const logs: AuditLogEntry[] = (rawLogs ?? []).map((l) => ({
    id: l.id,
    schoolId: l.school_id,
    schoolNameAr: l.school_id ? (schoolMap.get(l.school_id) ?? null) : null,
    actorId: l.actor_id,
    actorNameAr: l.actor_id ? (actorMap.get(l.actor_id) ?? null) : null,
    action: l.action,
    entityType: l.entity_type,
    details: l.details,
    createdAt: l.created_at,
  }));

  return ok({ logs });
}

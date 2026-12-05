"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  EXCLUSIVE_SUPER_ADMIN_EMAIL,
  isVerifiedSuperAdmin,
} from "@/application/auth/guards";
import { provisionSchoolK12CurriculumAndHalls } from "@/application/schools/school-curriculum-seed";
import type { EducationSystem, StageCode } from "@/domain/academic/schemas";
import { isBranchingGradeCode } from "@/domain/academic/k12-curriculum";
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
    .default("#011738"),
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
  gradeId: z.string().uuid().nullable().optional(),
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

  try {
    await provisionSchoolK12CurriculumAndHalls(supabase, schoolRow.id);
  } catch (seedError) {
    return err(
      "INTERNAL_ERROR",
      seedError instanceof Error ? seedError.message : "تعذر تهيئة مناهج المدرسة."
    );
  }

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
  readonly gradeId: string | null;
  readonly trackId: string | null;
  readonly selectedElectiveSubjectId: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface SuperAdminSchoolTrackOption {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly electives: readonly { readonly id: string; readonly code: string; readonly nameAr: string; readonly electiveGroupCode: string | null }[];
}

export interface SuperAdminSchoolGradeOption {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly stageCode: StageCode;
  readonly educationSystem: EducationSystem | null;
  readonly sortOrder: number;
  readonly hasBranchSelection: boolean;
  readonly tracks: readonly SuperAdminSchoolTrackOption[];
}

export interface SuperAdminUsersBundle {
  readonly users: readonly SuperAdminUserEntry[];
  readonly schools: readonly {
    readonly id: string;
    readonly slug: string;
    readonly nameAr: string;
    readonly governorate: string;
    readonly grades: readonly SuperAdminSchoolGradeOption[];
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
        .select("id, slug, name_ar, governorate")
        .order("name_ar"),
      supabase
        .from("academic_grades")
        .select("id, school_id, code, name_ar, stage_code, education_system, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("academic_tracks")
        .select("id, school_id, grade_id, code, name_ar, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("track_subjects")
        .select("track_id, elective_group_code, subjects!track_subjects_subject_id_fkey(id, code, name_ar, subject_type, elective_group_code, is_active)"),
      supabase
        .from("teacher_profiles")
        .select("id, specialty_ar"),
      supabase
        .from("student_enrollments")
        .select("student_id, grade_id, track_id, selected_elective_subject_id")
        .eq("is_active", true),
    ]);

  if (usersRes.error) {
    return err("INTERNAL_ERROR", usersRes.error.message);
  }

  const electivesByTrack = new Map<
    string,
    { id: string; code: string; nameAr: string; electiveGroupCode: string | null }[]
  >();
  for (const row of tsRes.data ?? []) {
    const sub = row.subjects as unknown as {
      id: string;
      code: string;
      name_ar: string;
      subject_type: string;
      elective_group_code: string | null;
      is_active: boolean;
    } | null;
    if (!sub || !sub.is_active || sub.subject_type !== "track_elective") continue;
    const list = electivesByTrack.get(row.track_id) ?? [];
    list.push({
      id: sub.id,
      code: sub.code,
      nameAr: sub.name_ar,
      electiveGroupCode: sub.elective_group_code ?? row.elective_group_code ?? null,
    });
    electivesByTrack.set(row.track_id, list);
  }

  const tracksByGrade = new Map<string, SuperAdminSchoolTrackOption[]>();
  for (const t of tracksRes.data ?? []) {
    const list = tracksByGrade.get(t.grade_id) ?? [];
    list.push({
      id: t.id,
      code: t.code,
      nameAr: t.name_ar,
      electives: electivesByTrack.get(t.id) ?? [],
    });
    tracksByGrade.set(t.grade_id, list);
  }

  const gradesBySchool = new Map<string, SuperAdminSchoolGradeOption[]>();
  for (const g of gradesRes.data ?? []) {
    const gradeTracks = tracksByGrade.get(g.id) ?? [];
    if (gradeTracks.length === 0) continue;
    const list = gradesBySchool.get(g.school_id) ?? [];
    list.push({
      id: g.id,
      code: g.code,
      nameAr: g.name_ar,
      stageCode: g.stage_code,
      educationSystem: g.education_system,
      sortOrder: g.sort_order,
      hasBranchSelection: isBranchingGradeCode(g.code) || gradeTracks.length > 1,
      tracks: gradeTracks,
    });
    gradesBySchool.set(g.school_id, list);
  }

  const specialtyByTeacher = new Map(
    (teacherProfilesRes.data ?? []).map((tp) => [tp.id, tp.specialty_ar])
  );
  const enrollmentByStudent = new Map(
    (enrollmentsRes.data ?? []).map((en) => [
      en.student_id,
      { gradeId: en.grade_id, trackId: en.track_id, electiveId: en.selected_elective_subject_id },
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
      gradeId: stuEnr?.gradeId ?? null,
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
      slug: s.slug,
      nameAr: s.name_ar,
      governorate: s.governorate,
      grades: gradesBySchool.get(s.id) ?? [],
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
      p_grade_id: parsed.data.gradeId ?? null,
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

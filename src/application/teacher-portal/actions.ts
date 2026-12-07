"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAdministerSchool, isVerifiedSuperAdmin } from "@/application/auth/guards";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type { TeacherApprovalStatus } from "@/infrastructure/supabase/database.types";
import { sendOtpVerificationEmail } from "@/infrastructure/email/gmail-smtp";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import { issueOtpChallenge } from "@/infrastructure/security/otp-challenge";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { verifyTurnstileToken } from "@/infrastructure/security/turnstile";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

export interface TeacherPortalSchoolItem {
  readonly schoolId: string;
  readonly slug: string;
  readonly nameAr: string;
  readonly governorate: string;
  readonly directorate: string;
  readonly membershipStatus: TeacherApprovalStatus | "none";
  readonly applicationNoteAr: string | null;
  readonly rejectionReasonAr: string | null;
  readonly approvedAt: string | null;
  readonly teacherSessionsCount: number;
  readonly upcomingSessionsCount: number;
  readonly lecturesCount: number;
}

export interface TeacherMultiSchoolPortalData {
  readonly teacherId: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly teacherCode: string;
  readonly specialtyAr: string;
  readonly qualificationsAr: string | null;
  readonly experienceYears: number;
  readonly bioAr: string | null;
  readonly whatsappPhone: string | null;
  readonly teachingSubjects: readonly string[];
  readonly teachingGrades: readonly string[];
  readonly bookletsCount: number;
  readonly quizzesCount: number;
  readonly totalQuizAttemptsCount: number;
  readonly approvedSchools: readonly TeacherPortalSchoolItem[];
  readonly availableSchools: readonly TeacherPortalSchoolItem[];
}

export interface AdminApprovedTeacherItem {
  readonly teacherId: string;
  readonly teacherCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly specialtyAr: string;
  readonly qualificationsAr: string | null;
  readonly experienceYears: number;
  readonly approvedAt: string | null;
  readonly totalSessionsCount: number;
  readonly upcomingSessionsCount: number;
  readonly assignedSubjects: readonly { readonly id: string; readonly nameAr: string }[];
}

export interface AdminTeacherJoinRequestItem {
  readonly teacherId: string;
  readonly teacherCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly specialtyAr: string;
  readonly qualificationsAr: string | null;
  readonly experienceYears: number;
  readonly applicationNoteAr: string | null;
  readonly rejectionReasonAr: string | null;
  readonly status: "pending" | "rejected";
  readonly appliedAt: string;
}

export interface SchoolAdminTeachersManagementData {
  readonly schoolId: string;
  readonly schoolSlug: string;
  readonly schoolNameAr: string;
  readonly approvedTeachers: readonly AdminApprovedTeacherItem[];
  readonly pendingRequests: readonly AdminTeacherJoinRequestItem[];
  readonly rejectedRequests: readonly AdminTeacherJoinRequestItem[];
  readonly schoolSubjects: readonly {
    readonly id: string;
    readonly nameAr: string;
    readonly gradeNameAr: string;
  }[];
}

const teacherSignupSchema = z.object({
  fullName: z.string().trim().min(3, "الاسم الكامل للمعلم مطلوب").max(120),
  email: z.string().trim().email("أدخل بريداً إلكترونياً صحيحاً"),
  phone: z
    .string()
    .trim()
    .regex(/^01[0125][0-9]{8}$/, "رقم الهاتف المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01"),
  password: z.string().min(8, "كلمة المرور يجب أن لا تقل عن ٨ أحرف").max(128),
  specialtyAr: z.string().trim().max(120).optional().default(""),
  qualificationsAr: z.string().trim().max(240).optional().default(""),
  experienceYears: z.coerce.number().int().min(0).max(50).default(0),
  teachingSubjects: z.array(z.string().trim().min(2).max(120)).max(12).optional().default([]),
  teachingGrades: z.array(z.string().trim().min(2).max(40)).max(15).optional().default([]),
  whatsappPhone: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^01[0125][0-9]{8}$/.test(v),
      "رقم الواتساب المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01"
    )
    .optional()
    .nullable(),
  bioAr: z.string().trim().max(400).optional().nullable(),
  targetSchoolId: z.string().trim().optional().nullable(),
  customSchoolNameAr: z.string().trim().max(120).optional().nullable(),
  applicationNoteAr: z.string().trim().max(400).optional().nullable(),
  turnstileToken: z.string().trim().min(1).optional(),
});

const applyToSchoolSchema = z.object({
  schoolId: z.string().uuid("معرّف المدرسة غير صالح"),
  noteAr: z.string().trim().max(400).optional().nullable(),
});

const reviewMembershipSchema = z.object({
  schoolSlug: z.string().trim().min(2),
  teacherId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  subjectIds: z.array(z.string().uuid()).default([]),
  rejectionReasonAr: z.string().trim().max(300).optional().nullable(),
});

/**
 * Registers a brand new Teacher account and dispatches a mandatory Email OTP verification code.
 */
export async function signUpTeacherWithOtpAction(
  rawInput: z.infer<typeof teacherSignupSchema>
): Promise<ActionResult<{ readonly requiresOtp: true; readonly email: string }>> {
  const parsed = teacherSignupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى مراجعة بيانات المعلم المدخلة."
    );
  }

  const input = parsed.data;
  const normalizedEmail = input.email.trim().toLowerCase();
  const clientIp = await getClientIpHint();
  const turnstileRes = await verifyTurnstileToken(input.turnstileToken, {
    remoteIp: clientIp,
  });
  if (!turnstileRes.ok) {
    return err("FORBIDDEN", "تعذر التحقق الأمني من الطلب.");
  }
  const limit = await checkRateLimit(
    `auth:teacher_signup:${clientIp}:${normalizedEmail}`,
    { limit: 6, windowMs: 120_000 }
  );
  if (!limit.allowed) {
    return err("RATE_LIMITED", "محاولات تسجيل متكررة، يرجى الانتظار قليلاً.");
  }

  const leakedCheck = await checkLeakedPassword(input.password);
  if (leakedCheck.compromised) {
    return err(
      "VALIDATION_ERROR",
      "كلمة المرور هذه ظهرت في تسريبات بيانات سابقة. يرجى اختيار كلمة مرور أقوى."
    );
  }

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (existingProfile) {
      return err(
        "CONFLICT",
        "هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول من صفحة المعلمين."
      );
    }
  }

  const supabase = await createSupabaseServerClient();

  if (input.targetSchoolId === "__other__") {
    const cleanCustom = input.customSchoolNameAr?.trim() ?? "";
    if (cleanCustom.length < 3) {
      return err("VALIDATION_ERROR", "يرجى كتابة اسم المدرسة (٣ أحرف على الأقل).");
    }
  } else if (input.targetSchoolId) {
    const { data: school } = await supabase
      .from("schools")
      .select("id")
      .eq("id", input.targetSchoolId)
      .eq("is_active", true)
      .maybeSingle();

    if (!school) {
      return err("VALIDATION_ERROR", "المدرسة المختارة غير متاحة حالياً.");
    }
  }

  const resolvedSpecialty =
    input.specialtyAr.trim() ||
    input.teachingSubjects[0]?.trim() ||
    "";

  if (resolvedSpecialty.length < 2) {
    return err("VALIDATION_ERROR", "يرجى اختيار مادة دراسية واحدة على الأقل أو كتابة التخصص.");
  }

  const normalizedSubjects =
    input.teachingSubjects.length > 0
      ? Array.from(new Set(input.teachingSubjects.map((s) => s.trim()).filter(Boolean)))
      : [resolvedSpecialty];

  const { otpCode } = await issueOtpChallenge({
    accountType: "teacher",
    fullName: input.fullName,
    email: normalizedEmail,
    phone: input.phone,
    password: input.password,
    specialtyAr: resolvedSpecialty,
    qualificationsAr: input.qualificationsAr.trim(),
    experienceYears: input.experienceYears,
    teachingSubjects: normalizedSubjects,
    teachingGrades: Array.from(new Set(input.teachingGrades)),
    whatsappPhone: input.whatsappPhone?.trim() || input.phone,
    bioAr: input.bioAr?.trim() || null,
    targetSchoolId:
      input.targetSchoolId === "__other__"
        ? "__other__"
        : (input.targetSchoolId ?? null),
    customSchoolNameAr:
      input.targetSchoolId === "__other__"
        ? (input.customSchoolNameAr?.trim() ?? null)
        : null,
    applicationNoteAr: input.applicationNoteAr ?? null,
  });

  const emailRes = await sendOtpVerificationEmail({
    toEmail: normalizedEmail,
    recipientName: input.fullName,
    otpCode,
    accountType: "teacher",
  });

  if (!emailRes.sent) {
    return err(
      "INTERNAL_ERROR",
      emailRes.error ?? "تعذر إرسال رمز التحقق إلى البريد الإلكتروني."
    );
  }

  return ok({ requiresOtp: true, email: normalizedEmail });
}

/**
 * Loads the teacher's global Multi-School Portal (/teacher):
 * splits active schools into Approved Schools (ready to open) & Available Schools (apply / pending / rejected).
 */
export async function getTeacherMultiSchoolPortalData(): Promise<
  ActionResult<TeacherMultiSchoolPortalData>
> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول كبوابة معلم أولاً.");
  }

  const supabase = await createSupabaseServerClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, email, phone, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل.");
  }

  const isSuper = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? user.email,
  });

  if (profile.role !== "teacher" && !isSuper) {
    return err("FORBIDDEN", "هذه البوابة مخصصة لحسابات المعلمين فقط.");
  }

  const [tpRes, schoolsRes, membershipsRes, sessionsRes, lecturesRes, bookletsRes, quizzesRes, attemptsRes] =
    await Promise.all([
      supabase
        .from("teacher_profiles")
        .select(
          "teacher_code, specialty_ar, qualifications_ar, experience_years, bio_ar, whatsapp_phone, teaching_subjects, teaching_grades"
        )
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("schools")
        .select("id, slug, name_ar, governorate, directorate")
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("teacher_school_memberships")
        .select("school_id, status, application_note_ar, rejection_reason_ar, approved_at")
        .eq("teacher_id", user.id),
      supabase
        .from("sessions")
        .select("school_id, starts_at, status")
        .eq("teacher_id", user.id)
        .neq("status", "cancelled"),
      supabase
        .from("lectures")
        .select("school_id")
        .eq("teacher_id", user.id),
      supabase
        .from("teacher_booklets")
        .select("id", { count: "exact", head: true })
        .eq("teacher_id", user.id),
      supabase
        .from("teacher_quizzes")
        .select("id", { count: "exact", head: true })
        .eq("teacher_id", user.id),
      supabase.rpc("get_teacher_quiz_attempts"),
    ]);

  const membershipBySchool = new Map<
    string,
    {
      status: TeacherApprovalStatus;
      note: string | null;
      reason: string | null;
      approvedAt: string | null;
    }
  >();

  for (const m of membershipsRes.data ?? []) {
    membershipBySchool.set(m.school_id, {
      status: m.status,
      note: m.application_note_ar,
      reason: m.rejection_reason_ar,
      approvedAt: m.approved_at,
    });
  }

  const nowMs = Date.now();
  const totalSessionsBySchool = new Map<string, number>();
  const upcomingBySchool = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    totalSessionsBySchool.set(
      s.school_id,
      (totalSessionsBySchool.get(s.school_id) ?? 0) + 1
    );
    if (new Date(s.starts_at).getTime() >= nowMs && (s.status === "scheduled" || s.status === "full")) {
      upcomingBySchool.set(
        s.school_id,
        (upcomingBySchool.get(s.school_id) ?? 0) + 1
      );
    }
  }

  const lecturesBySchool = new Map<string, number>();
  for (const l of lecturesRes.data ?? []) {
    lecturesBySchool.set(l.school_id, (lecturesBySchool.get(l.school_id) ?? 0) + 1);
  }

  const approvedSchools: TeacherPortalSchoolItem[] = [];
  const availableSchools: TeacherPortalSchoolItem[] = [];

  for (const school of schoolsRes.data ?? []) {
    const m = membershipBySchool.get(school.id);
    const status: TeacherApprovalStatus | "none" = m?.status ?? "none";

    const item: TeacherPortalSchoolItem = {
      schoolId: school.id,
      slug: school.slug,
      nameAr: school.name_ar,
      governorate: school.governorate,
      directorate: school.directorate,
      membershipStatus: status,
      applicationNoteAr: m?.note ?? null,
      rejectionReasonAr: m?.reason ?? null,
      approvedAt: m?.approvedAt ?? null,
      teacherSessionsCount: totalSessionsBySchool.get(school.id) ?? 0,
      upcomingSessionsCount: upcomingBySchool.get(school.id) ?? 0,
      lecturesCount: lecturesBySchool.get(school.id) ?? 0,
    };

    if (status === "approved") {
      approvedSchools.push(item);
    } else {
      availableSchools.push(item);
    }
  }

  return ok({
    teacherId: user.id,
    fullName: profile.full_name,
    email: profile.email ?? user.email ?? null,
    phone: profile.phone,
    teacherCode: tpRes.data?.teacher_code ?? "T-NEW",
    specialtyAr: tpRes.data?.specialty_ar ?? "معلم بـ منصة مدرستي",
    qualificationsAr: tpRes.data?.qualifications_ar ?? null,
    experienceYears: tpRes.data?.experience_years ?? 0,
    bioAr: tpRes.data?.bio_ar ?? null,
    whatsappPhone: tpRes.data?.whatsapp_phone ?? null,
    teachingSubjects: tpRes.data?.teaching_subjects ?? [],
    teachingGrades: tpRes.data?.teaching_grades ?? [],
    bookletsCount: bookletsRes.count ?? 0,
    quizzesCount: quizzesRes.count ?? 0,
    totalQuizAttemptsCount: Array.isArray(attemptsRes.data)
      ? attemptsRes.data.length
      : 0,
    approvedSchools,
    availableSchools,
  });
}

/**
 * Applies for teacher membership in an available school atomically via SECURITY DEFINER RPC.
 */
export async function applyTeacherToSchoolAction(
  rawInput: z.infer<typeof applyToSchoolSchema>
): Promise<ActionResult<{ readonly schoolId: string }>> {
  const parsed = applyToSchoolSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "البيانات غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const rl = await checkRateLimit(`teacher:apply:${user.id}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "طلبات متكررة، يرجى الانتظار قليلاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("apply_teacher_to_school", {
    p_school_id: parsed.data.schoolId,
    p_note_ar: parsed.data.noteAr ?? null,
  });

  if (error || !data) {
    return err("VALIDATION_ERROR", error?.message ?? "تعذر إرسال طلب الانضمام.");
  }

  if (!data.ok) {
    return err("VALIDATION_ERROR", data.message_ar);
  }

  revalidatePath("/teacher");
  return ok({ schoolId: parsed.data.schoolId });
}

/**
 * Loads School Admin Teachers Console (/s/[schoolSlug]/admin/teachers):
 * Approved Teachers (full names, subjects, total session counts) + Incoming Requests (with full details for review modal).
 */
export async function getSchoolAdminTeachersManagementData(
  schoolSlug: string
): Promise<ActionResult<SchoolAdminTeachersManagementData>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول بحساب إدارة المدرسة.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: school } = await supabase
    .from("schools")
    .select("id, slug, name_ar")
    .eq("slug", schoolSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const { data: adminProfile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!canAdministerSchool(adminProfile, school.id)) {
    return err("FORBIDDEN", "هذه الصفحة متاحة لمدير هذه المدرسة فقط.");
  }

  const [membershipsRes, gradesRes, sessionsRes, tsRes] = await Promise.all([
    supabase
      .from("teacher_school_memberships")
      .select("teacher_id, status, application_note_ar, rejection_reason_ar, approved_at, created_at")
      .eq("school_id", school.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("academic_grades")
      .select("id, name_ar, sort_order")
      .eq("school_id", school.id)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("sessions")
      .select("teacher_id, starts_at, status")
      .eq("school_id", school.id)
      .neq("status", "cancelled"),
    supabase
      .from("teacher_subjects")
      .select("teacher_id, subjects!teacher_subjects_subject_id_fkey ( id, name_ar )")
      .eq("school_id", school.id),
  ]);

  const teacherIds = Array.from(
    new Set((membershipsRes.data ?? []).map((m) => m.teacher_id))
  );

  const profilesMap = new Map<
    string,
    { fullName: string; email: string | null; phone: string | null }
  >();
  const teacherProfilesMap = new Map<
    string,
    {
      teacherCode: string;
      specialtyAr: string;
      qualificationsAr: string | null;
      experienceYears: number;
    }
  >();

  if (teacherIds.length > 0) {
    const [pRes, tpRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .in("id", teacherIds),
      supabase
        .from("teacher_profiles")
        .select("id, teacher_code, specialty_ar, qualifications_ar, experience_years")
        .in("id", teacherIds),
    ]);

    for (const p of pRes.data ?? []) {
      profilesMap.set(p.id, {
        fullName: p.full_name,
        email: p.email,
        phone: p.phone,
      });
    }
    for (const tp of tpRes.data ?? []) {
      teacherProfilesMap.set(tp.id, {
        teacherCode: tp.teacher_code,
        specialtyAr: tp.specialty_ar,
        qualificationsAr: tp.qualifications_ar,
        experienceYears: tp.experience_years,
      });
    }
  }

  const gradeNameMap = new Map(
    (gradesRes.data ?? []).map((g) => [g.id, { nameAr: g.name_ar, sortOrder: g.sort_order }])
  );
  const { data: subjRows } = await supabase
    .from("subjects")
    .select("id, name_ar, grade_id")
    .eq("school_id", school.id)
    .eq("is_active", true)
    .order("name_ar", { ascending: true });

  const schoolSubjects = (subjRows ?? [])
    .filter((s) => gradeNameMap.has(s.grade_id))
    .map((s) => ({
      id: s.id,
      nameAr: s.name_ar,
      gradeNameAr: gradeNameMap.get(s.grade_id)?.nameAr ?? "",
      sortOrder: gradeNameMap.get(s.grade_id)?.sortOrder ?? 99,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.nameAr.localeCompare(b.nameAr, "ar"))
    .map(({ id, nameAr, gradeNameAr }) => ({ id, nameAr, gradeNameAr }));

  const nowMs = Date.now();
  const totalSessionsMap = new Map<string, number>();
  const upcomingSessionsMap = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    totalSessionsMap.set(s.teacher_id, (totalSessionsMap.get(s.teacher_id) ?? 0) + 1);
    if (
      new Date(s.starts_at).getTime() >= nowMs &&
      (s.status === "scheduled" || s.status === "full")
    ) {
      upcomingSessionsMap.set(
        s.teacher_id,
        (upcomingSessionsMap.get(s.teacher_id) ?? 0) + 1
      );
    }
  }

  const subjectsByTeacher = new Map<string, { id: string; nameAr: string }[]>();
  for (const row of tsRes.data ?? []) {
    const subj = row.subjects as unknown as { id: string; name_ar: string } | null;
    if (!subj) continue;
    const list = subjectsByTeacher.get(row.teacher_id) ?? [];
    list.push({ id: subj.id, nameAr: subj.name_ar });
    subjectsByTeacher.set(row.teacher_id, list);
  }

  const approvedTeachers: AdminApprovedTeacherItem[] = [];
  const pendingRequests: AdminTeacherJoinRequestItem[] = [];
  const rejectedRequests: AdminTeacherJoinRequestItem[] = [];

  for (const m of membershipsRes.data ?? []) {
    const p = profilesMap.get(m.teacher_id);
    const tp = teacherProfilesMap.get(m.teacher_id);
    const fullName = p?.fullName ?? "معلم";
    const email = p?.email ?? null;
    const phone = p?.phone ?? null;
    const teacherCode = tp?.teacherCode ?? "T-MEMBER";
    const specialtyAr = tp?.specialtyAr ?? "معلم مادة";
    const qualificationsAr = tp?.qualificationsAr ?? null;
    const experienceYears = tp?.experienceYears ?? 0;

    if (m.status === "approved") {
      approvedTeachers.push({
        teacherId: m.teacher_id,
        teacherCode,
        fullName,
        email,
        phone,
        specialtyAr,
        qualificationsAr,
        experienceYears,
        approvedAt: m.approved_at,
        totalSessionsCount: totalSessionsMap.get(m.teacher_id) ?? 0,
        upcomingSessionsCount: upcomingSessionsMap.get(m.teacher_id) ?? 0,
        assignedSubjects: subjectsByTeacher.get(m.teacher_id) ?? [],
      });
    } else if (m.status === "rejected") {
      rejectedRequests.push({
        teacherId: m.teacher_id,
        teacherCode,
        fullName,
        email,
        phone,
        specialtyAr,
        qualificationsAr,
        experienceYears,
        applicationNoteAr: m.application_note_ar,
        rejectionReasonAr: m.rejection_reason_ar,
        status: "rejected",
        appliedAt: m.created_at,
      });
    } else {
      pendingRequests.push({
        teacherId: m.teacher_id,
        teacherCode,
        fullName,
        email,
        phone,
        specialtyAr,
        qualificationsAr,
        experienceYears,
        applicationNoteAr: m.application_note_ar,
        rejectionReasonAr: m.rejection_reason_ar,
        status: "pending",
        appliedAt: m.created_at,
      });
    }
  }

  approvedTeachers.sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));

  return ok({
    schoolId: school.id,
    schoolSlug: school.slug,
    schoolNameAr: school.name_ar,
    approvedTeachers,
    pendingRequests,
    rejectedRequests,
    schoolSubjects,
  });
}

/**
 * Approves or rejects a teacher's membership application in the target school via RPC.
 */
export async function reviewTeacherMembershipAction(
  rawInput: z.infer<typeof reviewMembershipSchema>
): Promise<ActionResult<{ readonly decision: "approved" | "rejected" }>> {
  const parsed = reviewMembershipSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "بيانات غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: school } = await supabase
    .from("schools")
    .select("id")
    .eq("slug", parsed.data.schoolSlug)
    .maybeSingle();

  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const { data, error } = await supabase.rpc("review_teacher_membership", {
    p_school_id: school.id,
    p_teacher_id: parsed.data.teacherId,
    p_decision: parsed.data.decision,
    p_subject_ids: parsed.data.subjectIds,
    p_rejection_reason_ar: parsed.data.rejectionReasonAr ?? null,
  });

  if (error || !data) {
    return err("FORBIDDEN", error?.message ?? "تعذر تنفيذ قرار الاعتماد.");
  }

  if (!data.ok) {
    return err("FORBIDDEN", data.message_ar);
  }

  revalidatePath(`/s/${parsed.data.schoolSlug}/admin/teachers`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/admin`);
  revalidatePath("/teacher");

  return ok({ decision: data.decision });
}

"use server";

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { z } from "zod";
import { canAdministerSchool, isVerifiedSuperAdmin } from "@/application/auth/guards";
import { SECRET_LECTURE_MIN_PASSWORD_LENGTH } from "@/domain/lectures/filters";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type { EducationSystem, StageCode } from "@/domain/academic/schemas";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import type {
  Database,
  LectureVisibility,
  SecretLecturePreviewRpcResult,
  UnlockSecretLectureRpcResult,
} from "@/infrastructure/supabase/database.types";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";
import { getTrackStyle } from "@/lib/design-tokens";
import { getPublicEnv } from "@/lib/env";
import { resolveExternalVideoEmbed } from "@/lib/lecture-media";

const publishLectureSchema = z.object({
  schoolSlug: z.string().min(1),
  subjectId: z.string().uuid("معرّف المادة غير صالح"),
  sessionId: z.string().uuid("معرّف الحصة غير صالح").nullable().optional(),
  titleAr: z.string().trim().min(3, "عنوان المحاضرة يجب أن يكون ٣ أحرف على الأقل").max(160),
  descriptionAr: z.string().trim().max(1000).optional(),
  visibility: z.enum(["public", "attendees_only", "secret"]),
  externalVideoUrl: z.string().trim().url("يرجى إدخال رابط فيديو صحيح يبدأ بـ https://").max(600),
  durationMinutes: z.number().int().min(1).max(600).nullable().optional(),
  secretPassword: z.string().max(100).optional(),
});

const updateLectureSchema = z.object({
  schoolSlug: z.string().min(1),
  lectureId: z.string().uuid(),
  titleAr: z.string().trim().min(3).max(160),
  descriptionAr: z.string().trim().max(1000).optional(),
  visibility: z.enum(["public", "attendees_only", "secret"]),
  sessionId: z.string().uuid().nullable().optional(),
  externalVideoUrl: z.string().trim().max(600).optional(),
  isPublished: z.boolean().optional(),
  newSecretPassword: z.string().max(100).optional(),
});

const deleteLectureSchema = z.object({
  schoolSlug: z.string().min(1),
  lectureId: z.string().uuid(),
});

const unlockSecretSchema = z.object({
  schoolSlug: z.string().min(1),
  shareToken: z.string().trim().min(6).max(80),
  password: z.string().min(1, "يرجى إدخال كلمة المرور").max(100),
});

export interface TeacherLectureRecord {
  readonly id: string;
  readonly titleAr: string;
  readonly descriptionAr: string | null;
  readonly visibility: LectureVisibility;
  readonly subjectId: string;
  readonly subjectNameAr: string;
  readonly sessionId: string | null;
  readonly sessionTitleAr: string | null;
  readonly shareToken: string;
  readonly durationMinutes: number | null;
  readonly externalVideoUrl: string | null;
  readonly providerLabelAr: string;
  readonly isPublished: boolean;
  readonly createdAt: string;
}

export interface TeacherLecturesWorkspaceData {
  readonly schoolId: string;
  readonly schoolSlug: string;
  readonly schoolNameAr: string;
  readonly teacherId: string;
  readonly subjects: readonly {
    readonly id: string;
    readonly nameAr: string;
    readonly gradeId: string;
    readonly gradeCode: string;
    readonly gradeNameAr: string;
    readonly stageCode: StageCode;
    readonly educationSystem: EducationSystem | null;
  }[];
  readonly sessions: readonly {
    readonly id: string;
    readonly titleAr: string;
    readonly subjectId: string;
    readonly subjectNameAr: string;
    readonly startsAt: string;
  }[];
  readonly lectures: readonly TeacherLectureRecord[];
}

export interface StudentLectureCardItem {
  readonly id: string;
  readonly titleAr: string;
  readonly descriptionAr: string | null;
  readonly visibility: LectureVisibility;
  readonly subjectId: string;
  readonly subjectNameAr: string;
  readonly teacherCode: string;
  readonly sessionId: string | null;
  readonly sessionTitleAr: string | null;
  readonly sessionStartsAt: string | null;
  readonly durationMinutes: number | null;
  readonly providerLabelAr: string;
  readonly createdAt: string;
  readonly canWatch: boolean;
  readonly accessReasonAr: string;
  readonly requiresLoginToCheck: boolean;
}

export interface SchoolLecturesCatalogData {
  readonly schoolId: string;
  readonly schoolSlug: string;
  readonly schoolNameAr: string;
  readonly isAuthenticated: boolean;
  readonly subjects: readonly { readonly id: string; readonly nameAr: string }[];
  readonly lectures: readonly StudentLectureCardItem[];
}

export interface GlobalLectureCardItem extends StudentLectureCardItem {
  readonly schoolId: string;
  readonly schoolSlug: string;
  readonly schoolNameAr: string;
  readonly subjectKey: string;
  readonly gradeCode: string;
  readonly gradeNameAr: string;
  readonly stageCode: StageCode;
  readonly educationSystem: EducationSystem | null;
  readonly trackCodes: readonly string[];
  readonly trackNamesAr: readonly string[];
  readonly isCommonSubject: boolean;
}

export interface GlobalLecturesCatalogData {
  readonly isAuthenticated: boolean;
  readonly grades: readonly {
    readonly code: string;
    readonly nameAr: string;
    readonly stageCode: StageCode;
    readonly educationSystem: EducationSystem | null;
    readonly sortOrder: number;
  }[];
  readonly tracks: readonly {
    readonly code: string;
    readonly nameAr: string;
    readonly gradeCode: string;
  }[];
  readonly subjects: readonly {
    readonly key: string;
    readonly nameAr: string;
    readonly gradeCode: string;
    readonly stageCode: StageCode;
    readonly educationSystem: EducationSystem | null;
    readonly trackCodes: readonly string[];
    readonly isCommonSubject: boolean;
  }[];
  readonly lectures: readonly GlobalLectureCardItem[];
}

export interface PlaybackMediaPayload {
  readonly lectureId: string;
  readonly titleAr: string;
  readonly kind: "video" | "iframe";
  readonly src: string;
}

export interface SecretLecturePreviewData {
  readonly found: true;
  readonly lectureId: string;
  readonly titleAr: string;
  readonly descriptionAr: string | null;
  readonly visibility: LectureVisibility;
  readonly durationMinutes: number | null;
  readonly createdAt: string;
  readonly schoolNameAr: string;
  readonly schoolSlug: string;
  readonly subjectNameAr: string;
  readonly teacherCode: string;
  readonly specialtyAr: string;
  readonly alreadyUnlocked: boolean;
}

async function resolveActiveSchool(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  slug: string
) {
  const { data } = await supabase
    .from("schools")
    .select("id, slug, name_ar")
    .eq("slug", slug.trim().toLowerCase())
    .eq("is_active", true)
    .maybeSingle();
  return data;
}

async function requireApprovedTeacherOrAdmin(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  schoolId: string
): Promise<ActionResult<{ readonly role: string; readonly userId: string }>> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل حالياً.");
  }

  if (canAdministerSchool(profile, schoolId)) {
    return ok({
      role: isVerifiedSuperAdmin(profile) ? "super_admin" : "school_admin",
      userId,
    });
  }

  if (profile.role === "teacher") {
    const { data: membership } = await supabase
      .from("teacher_school_memberships")
      .select("status")
      .eq("teacher_id", userId)
      .eq("school_id", schoolId)
      .maybeSingle();

    if (membership?.status === "approved") {
      return ok({ role: profile.role, userId });
    }
    return err("FORBIDDEN", "يلزم اعتماد عضويتك في هذه المدرسة أولاً.");
  }

  return err("FORBIDDEN", "هذه الصفحة خاصة بمعلمي المدرسة المعتمدين فقط.");
}

/**
 * Loads Baccalaureate subjects, sessions, and link-only lectures for a school.
 */
export async function getTeacherLecturesData(
  schoolSlug: string
): Promise<ActionResult<TeacherLecturesWorkspaceData>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول بحساب معلم المدرسة أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const authCheck = await requireApprovedTeacherOrAdmin(supabase, user.id, school.id);
  if (!authCheck.ok) {
    return authCheck;
  }

  const isTeacherOnly = authCheck.data.role === "teacher";

  const { data: activeGrades } = await supabase
    .from("academic_grades")
    .select("id, code, name_ar, stage_code, education_system, sort_order")
    .eq("school_id", school.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  const gradeMetaMap = new Map(
    (activeGrades ?? []).map((g) => [g.id, g])
  );

  const [teacherSubjectsRes, allSubjectsRes, sessionsRes, lecturesRes] =
    await Promise.all([
      isTeacherOnly
        ? supabase
            .from("teacher_subjects")
            .select("subjects!teacher_subjects_subject_id_fkey(id, name_ar, grade_id, is_active)")
            .eq("teacher_id", user.id)
            .eq("school_id", school.id)
        : Promise.resolve({ data: [] }),
      supabase
        .from("subjects")
        .select("id, name_ar, grade_id")
        .eq("school_id", school.id)
        .eq("is_active", true)
        .order("name_ar"),
      supabase
        .from("sessions")
        .select("id, title_ar, subject_id, starts_at, teacher_id, subjects!sessions_subject_id_fkey(name_ar)")
        .eq("school_id", school.id)
        .neq("status", "cancelled")
        .order("starts_at", { ascending: false })
        .limit(60),
      supabase
        .from("lectures")
        .select(`
          id,
          title_ar,
          description_ar,
          visibility,
          subject_id,
          session_id,
          share_token,
          duration_minutes,
          is_published,
          created_at,
          subjects!lectures_subject_id_fkey(name_ar),
          sessions!lectures_session_id_fkey(title_ar),
          lecture_media(external_video_url)
        `)
        .eq("school_id", school.id)
        .order("created_at", { ascending: false }),
    ]);

  const assignedSubjects = (
    (teacherSubjectsRes.data ?? []) as Array<{
      subjects: { id: string; name_ar: string; grade_id: string; is_active: boolean } | null;
    }>
  )
    .map((r) => r.subjects)
    .filter(
      (s): s is { id: string; name_ar: string; grade_id: string; is_active: boolean } =>
        Boolean(s && s.is_active && gradeMetaMap.has(s.grade_id))
    )
    .map((s) => {
      const g = gradeMetaMap.get(s.grade_id)!;
      return {
        id: s.id,
        nameAr: s.name_ar,
        gradeId: g.id,
        gradeCode: g.code,
        gradeNameAr: g.name_ar,
        stageCode: g.stage_code,
        educationSystem: g.education_system,
      };
    });

  const fallbackSubjects = (
    (allSubjectsRes.data ?? []) as Array<{ id: string; name_ar: string; grade_id: string }>
  )
    .filter((s) => gradeMetaMap.has(s.grade_id))
    .map((s) => {
      const g = gradeMetaMap.get(s.grade_id)!;
      return {
        id: s.id,
        nameAr: s.name_ar,
        gradeId: g.id,
        gradeCode: g.code,
        gradeNameAr: g.name_ar,
        stageCode: g.stage_code,
        educationSystem: g.education_system,
      };
    });

  const subjects =
    isTeacherOnly && assignedSubjects.length > 0 ? assignedSubjects : fallbackSubjects;

  const sessions = (
    (sessionsRes.data ?? []) as Array<{
      id: string;
      title_ar: string;
      subject_id: string;
      starts_at: string;
      teacher_id: string;
      subjects: { name_ar: string } | null;
    }>
  )
    .filter((s) => !isTeacherOnly || s.teacher_id === user.id)
    .map((s) => ({
      id: s.id,
      titleAr: s.title_ar,
      subjectId: s.subject_id,
      subjectNameAr: s.subjects?.name_ar ?? "مادة دراسية",
      startsAt: s.starts_at,
    }));

  const rawLectures = (lecturesRes.data ?? []) as Array<{
    id: string;
    title_ar: string;
    description_ar: string | null;
    visibility: LectureVisibility;
    subject_id: string;
    session_id: string | null;
    share_token: string;
    duration_minutes: number | null;
    is_published: boolean;
    created_at: string;
    subjects: { name_ar: string } | null;
    sessions: { title_ar: string } | null;
    lecture_media:
      | { external_video_url: string | null }
      | Array<{ external_video_url: string | null }>
      | null;
  }>;

  const lectures: TeacherLectureRecord[] = rawLectures.map((l) => {
    const media = Array.isArray(l.lecture_media)
      ? l.lecture_media[0]
      : l.lecture_media;
    const url = media?.external_video_url ?? null;
    const resolved = url ? resolveExternalVideoEmbed(url) : null;
    return {
      id: l.id,
      titleAr: l.title_ar,
      descriptionAr: l.description_ar,
      visibility: l.visibility,
      subjectId: l.subject_id,
      subjectNameAr: l.subjects?.name_ar ?? "مادة دراسية",
      sessionId: l.session_id,
      sessionTitleAr: l.sessions?.title_ar ?? null,
      shareToken: l.share_token,
      durationMinutes: l.duration_minutes,
      externalVideoUrl: url,
      providerLabelAr: resolved?.providerLabelAr ?? "رابط خارجي",
      isPublished: l.is_published,
      createdAt: l.created_at,
    };
  });

  return ok({
    schoolId: school.id,
    schoolSlug: school.slug,
    schoolNameAr: school.name_ar,
    teacherId: user.id,
    subjects,
    sessions,
    lectures,
  });
}

/**
 * Publishes a Link-Only recorded lecture record bound to a validated video embed URL
 * with 3-tier access control (public / attendees_only / secret password).
 */
export async function publishLectureAction(
  rawInput: z.input<typeof publishLectureSchema>
): Promise<
  ActionResult<{
    readonly lectureId: string;
    readonly shareToken: string;
    readonly providerLabelAr: string;
  }>
> {
  const parsed = publishLectureSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "البيانات غير مكتملة.");
  }

  const input = parsed.data;
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  if (input.visibility === "attendees_only" && !input.sessionId) {
    return err(
      "VALIDATION_ERROR",
      "يجب اختيار الحصة المرتبطة عند تحديد الوصول «للحاضرين فقط»."
    );
  }

  if (
    input.visibility === "secret" &&
    (!input.secretPassword ||
      input.secretPassword.trim().length < SECRET_LECTURE_MIN_PASSWORD_LENGTH)
  ) {
    return err(
      "VALIDATION_ERROR",
      "يرجى تحديد كلمة مرور لا تقل عن ٦ أحرف أو أرقام للمحاضرة السرية."
    );
  }

  const cleanExternalUrl = input.externalVideoUrl.trim();
  const embed = resolveExternalVideoEmbed(cleanExternalUrl);
  if (!embed) {
    return err(
      "VALIDATION_ERROR",
      "الرابط غير مدعوم. استخدم رابط يوتيوب أو Google Drive أو Vimeo أو Dailymotion أو Loom أو رابط فيديو HTTPS مباشر."
    );
  }

  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, input.schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const authCheck = await requireApprovedTeacherOrAdmin(supabase, user.id, school.id);
  if (!authCheck.ok) {
    return authCheck;
  }

  const rl = await checkRateLimit(`lectures:publish:${user.id}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات نشر متكررة، يرجى الانتظار قليلاً.");
  }

  const shareToken = randomBytes(12).toString("base64url");

  const { data: inserted, error: insertError } = await supabase
    .from("lectures")
    .insert({
      school_id: school.id,
      subject_id: input.subjectId,
      session_id: input.sessionId ?? null,
      teacher_id: user.id,
      title_ar: input.titleAr,
      description_ar: input.descriptionAr?.trim() || null,
      visibility: input.visibility,
      duration_minutes: input.durationMinutes ?? null,
      share_token: shareToken,
      is_published: true,
    })
    .select("id, share_token")
    .single();

  if (insertError || !inserted) {
    return err("INTERNAL_ERROR", insertError?.message ?? "تعذر نشر المحاضرة.");
  }

  const { error: mediaError } = await supabase.from("lecture_media").insert({
    lecture_id: inserted.id,
    storage_path: null,
    external_video_url: cleanExternalUrl,
  });

  if (mediaError) {
    await supabase.from("lectures").delete().eq("id", inserted.id);
    return err("INTERNAL_ERROR", "تعذر حفظ رابط الفيديو للمحاضرة.");
  }

  if (input.visibility === "secret" && input.secretPassword) {
    const { data: pwRes, error: pwErr } = await supabase.rpc(
      "set_lecture_secret_password",
      {
        p_lecture_id: inserted.id,
        p_password: input.secretPassword.trim(),
      }
    );

    if (pwErr || !pwRes?.ok) {
      await supabase.from("lectures").delete().eq("id", inserted.id);
      return err(
        "INTERNAL_ERROR",
        pwRes?.message_ar ?? "تعذر تشفير كلمة المرور الخاصة بالمحاضرة."
      );
    }
  }

  revalidatePath(`/s/${school.slug}/teacher/lectures`);
  revalidatePath(`/s/${school.slug}/lectures`);
  revalidatePath("/lectures");
  revalidateTag("lectures", "max");

  return ok({
    lectureId: inserted.id,
    shareToken: inserted.share_token,
    providerLabelAr: embed.providerLabelAr,
  });
}

export async function updateLectureAccessAction(
  rawInput: z.infer<typeof updateLectureSchema>
): Promise<ActionResult<{ readonly updated: true }>> {
  const parsed = updateLectureSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "البيانات المدخلة غير صحيحة.");
  }

  const input = parsed.data;
  if (input.visibility === "attendees_only" && !input.sessionId) {
    return err(
      "VALIDATION_ERROR",
      "اختر الحصة المرتبطة عند تفعيل خيار «للحاضرين فقط»."
    );
  }

  if (input.externalVideoUrl?.trim()) {
    const valid = resolveExternalVideoEmbed(input.externalVideoUrl.trim());
    if (!valid) {
      return err("VALIDATION_ERROR", "رابط الفيديو المحدث غير مدعوم.");
    }
  }

  const trimmedNewPassword = input.newSecretPassword?.trim() ?? "";
  if (
    input.visibility === "secret" &&
    trimmedNewPassword.length > 0 &&
    trimmedNewPassword.length < SECRET_LECTURE_MIN_PASSWORD_LENGTH
  ) {
    return err(
      "VALIDATION_ERROR",
      "يجب أن تكون كلمة مرور المحاضرة السرية ٦ أحرف على الأقل."
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, input.schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const authCheck = await requireApprovedTeacherOrAdmin(supabase, user.id, school.id);
  if (!authCheck.ok) {
    return authCheck;
  }

  const rl = await checkRateLimit(`lectures:publish:${user.id}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات نشر متكررة، يرجى الانتظار قليلاً.");
  }

  const { data: existingLecture } = await supabase
    .from("lectures")
    .select("id, visibility, teacher_id")
    .eq("id", input.lectureId)
    .eq("school_id", school.id)
    .maybeSingle();

  if (!existingLecture) {
    return err("NOT_FOUND", "المحاضرة غير موجودة.");
  }
  if (authCheck.data.role === "teacher" && existingLecture.teacher_id !== user.id) {
    return err("FORBIDDEN", "يمكنك تعديل محاضراتك فقط.");
  }
  if (
    input.visibility === "secret" &&
    existingLecture.visibility !== "secret" &&
    trimmedNewPassword.length < SECRET_LECTURE_MIN_PASSWORD_LENGTH
  ) {
    return err(
      "VALIDATION_ERROR",
      "عند تحويل المحاضرة إلى «سرية» يجب تحديد كلمة مرور من ٦ أحرف على الأقل."
    );
  }

  let updateQuery = supabase
    .from("lectures")
    .update({
      title_ar: input.titleAr,
      description_ar: input.descriptionAr?.trim() || null,
      visibility: input.visibility,
      session_id: input.sessionId ?? null,
      ...(input.isPublished !== undefined ? { is_published: input.isPublished } : {}),
    })
    .eq("id", input.lectureId)
    .eq("school_id", school.id);

  if (authCheck.data.role === "teacher") {
    updateQuery = updateQuery.eq("teacher_id", user.id);
  }

  const { error: updateErr } = await updateQuery;

  if (updateErr) {
    return err("INTERNAL_ERROR", updateErr.message);
  }

  if (input.externalVideoUrl?.trim()) {
    await supabase
      .from("lecture_media")
      .update({ external_video_url: input.externalVideoUrl.trim() })
      .eq("lecture_id", input.lectureId);
  }

  if (input.visibility === "secret" && input.newSecretPassword?.trim()) {
    const { data: pwRes, error: pwErr } = await supabase.rpc(
      "set_lecture_secret_password",
      {
        p_lecture_id: input.lectureId,
        p_password: input.newSecretPassword.trim(),
      }
    );
    if (pwErr || !pwRes?.ok) {
      return err(
        "INTERNAL_ERROR",
        pwRes?.message_ar ?? "تعذر تحديث كلمة المرور."
      );
    }
  }

  revalidatePath(`/s/${school.slug}/teacher/lectures`);
  revalidatePath(`/s/${school.slug}/lectures`);
  revalidatePath("/lectures");
  revalidateTag("lectures", "max");

  return ok({ updated: true });
}

export async function deleteLectureAction(
  rawInput: z.infer<typeof deleteLectureSchema>
): Promise<ActionResult<{ readonly deleted: true }>> {
  const parsed = deleteLectureSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "بيانات غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, parsed.data.schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const authCheck = await requireApprovedTeacherOrAdmin(supabase, user.id, school.id);
  if (!authCheck.ok) {
    return authCheck;
  }

  const rl = await checkRateLimit(`lectures:publish:${user.id}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات نشر متكررة، يرجى الانتظار قليلاً.");
  }

  let deleteQuery = supabase
    .from("lectures")
    .delete()
    .eq("id", parsed.data.lectureId)
    .eq("school_id", school.id);

  if (authCheck.data.role === "teacher") {
    deleteQuery = deleteQuery.eq("teacher_id", user.id);
  }

  const { error: delErr } = await deleteQuery;

  if (delErr) {
    return err("INTERNAL_ERROR", delErr.message);
  }

  revalidatePath(`/s/${school.slug}/teacher/lectures`);
  revalidatePath(`/s/${school.slug}/lectures`);
  revalidatePath("/lectures");
  revalidateTag("lectures", "max");

  return ok({ deleted: true });
}

export async function getSchoolLecturesCatalog(
  schoolSlug: string
): Promise<ActionResult<SchoolLecturesCatalogData>> {
  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const user = await getAuthenticatedUser();

  let isSchoolPrivileged = false;
  let checkedInSessionIds = new Set<string>();

  if (user) {
    const [{ data: profile }, { data: checkedBookings }] = await Promise.all([
      supabase
        .from("profiles")
        .select("role, school_id, email, is_active")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("bookings")
        .select("session_id")
        .eq("student_id", user.id)
        .eq("school_id", school.id)
        .eq("status", "checked_in"),
    ]);

    isSchoolPrivileged = canAdministerSchool(profile, school.id);
    checkedInSessionIds = new Set(
      (checkedBookings ?? []).map((b) => b.session_id)
    );
  }

  const [{ data: subjectsData }, { data: lecturesData }] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name_ar")
      .eq("school_id", school.id)
      .eq("is_active", true)
      .order("name_ar"),
    supabase
      .from("lectures")
      .select(`
        id,
        title_ar,
        description_ar,
        visibility,
        subject_id,
        session_id,
        teacher_id,
        duration_minutes,
        created_at,
        subjects!lectures_subject_id_fkey(name_ar),
        sessions!lectures_session_id_fkey(title_ar, starts_at),
        lecture_media(external_video_url)
      `)
      .eq("school_id", school.id)
      .eq("is_published", true)
      .in("visibility", ["public", "attendees_only"])
      .order("created_at", { ascending: false }),
  ]);

  const rawLectures = (lecturesData ?? []) as Array<{
    id: string;
    title_ar: string;
    description_ar: string | null;
    visibility: LectureVisibility;
    subject_id: string;
    session_id: string | null;
    teacher_id: string;
    duration_minutes: number | null;
    created_at: string;
    subjects: { name_ar: string } | null;
    sessions: { title_ar: string; starts_at: string } | null;
    lecture_media:
      | { external_video_url: string | null }
      | Array<{ external_video_url: string | null }>
      | null;
  }>;

  const teacherIds = [...new Set(rawLectures.map((l) => l.teacher_id))];
  const teacherCodeMap = new Map<string, string>();
  if (teacherIds.length > 0) {
    const [{ data: tpRows }, { data: profRows }] = await Promise.all([
      supabase
        .from("teacher_profiles")
        .select("id, teacher_code, specialty_ar")
        .in("id", teacherIds),
      supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", teacherIds),
    ]);
    const nameMap = new Map((profRows ?? []).map((p) => [p.id, p.full_name]));
    for (const row of tpRows ?? []) {
      const fullName = nameMap.get(row.id);
      teacherCodeMap.set(
        row.id,
        fullName ? `${fullName} · ${row.specialty_ar}` : `${row.teacher_code} · ${row.specialty_ar}`
      );
    }
  }

  const isPrivilegedStaff = isSchoolPrivileged;

  const lectures: StudentLectureCardItem[] = rawLectures.map((l) => {
    const isOwner = Boolean(user && l.teacher_id === user.id);
    const hasAttended = Boolean(
      l.session_id && checkedInSessionIds.has(l.session_id)
    );
    const media = Array.isArray(l.lecture_media)
      ? l.lecture_media[0]
      : l.lecture_media;
    const resolved = media?.external_video_url
      ? resolveExternalVideoEmbed(media.external_video_url)
      : null;

    let canWatch = false;
    let accessReasonAr = "";
    let requiresLoginToCheck = false;

    if (l.visibility === "public") {
      canWatch = true;
      accessReasonAr = "متاحة للمشاهدة للجميع";
    } else if (isOwner || isPrivilegedStaff) {
      canWatch = true;
      accessReasonAr = "صلاحية معلم / إدارة المدرسة";
    } else if (!user) {
      canWatch = false;
      requiresLoginToCheck = true;
      accessReasonAr = "سجّل دخولك أولاً للتحقق من حضورك في الحصة";
    } else if (hasAttended) {
      canWatch = true;
      accessReasonAr = "مفتوحة لك لأن المعلم سجّل حضورك ✓";
    } else {
      canWatch = false;
      accessReasonAr = "متاحة فقط للطلاب الذين سُجّل حضورهم في هذه الحصة";
    }

    return {
      id: l.id,
      titleAr: l.title_ar,
      descriptionAr: l.description_ar,
      visibility: l.visibility,
      subjectId: l.subject_id,
      subjectNameAr: l.subjects?.name_ar ?? "مادة دراسية",
      teacherCode: teacherCodeMap.get(l.teacher_id) ?? "معلم المادة",
      sessionId: l.session_id,
      sessionTitleAr: l.sessions?.title_ar ?? null,
      sessionStartsAt: l.sessions?.starts_at ?? null,
      durationMinutes: l.duration_minutes,
      providerLabelAr: resolved?.providerLabelAr ?? "رابط فيديو",
      createdAt: l.created_at,
      canWatch,
      accessReasonAr,
      requiresLoginToCheck,
    };
  });

  return ok({
    schoolId: school.id,
    schoolSlug: school.slug,
    schoolNameAr: school.name_ar,
    isAuthenticated: Boolean(user),
    subjects: ((subjectsData ?? []) as Array<{ id: string; name_ar: string }>).map((s) => ({
      id: s.id,
      nameAr: s.name_ar,
    })),
    lectures,
  });
}

export async function getLecturePlaybackAction(rawInput: {
  readonly schoolSlug: string;
  readonly lectureId: string;
}): Promise<ActionResult<PlaybackMediaPayload>> {
  const supabase = await createSupabaseServerClient();
  const school = await resolveActiveSchool(supabase, rawInput.schoolSlug);
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const { data: lecture } = await supabase
    .from("lectures")
    .select("id, title_ar, visibility, session_id, teacher_id, is_published")
    .eq("id", rawInput.lectureId)
    .eq("school_id", school.id)
    .maybeSingle();

  if (!lecture) {
    return err("NOT_FOUND", "المحاضرة غير موجودة.");
  }

  const user = await getAuthenticatedUser();
  const isOwner = Boolean(user && lecture.teacher_id === user.id);

  if (!lecture.is_published && !isOwner) {
    return err("FORBIDDEN", "هذه المحاضرة غير متاحة للعرض حالياً.");
  }

  if (lecture.visibility === "secret" && !isOwner) {
    return err(
      "FORBIDDEN",
      "هذه محاضرة سرية لا تُفتح إلا من الرابط المخصص وكلمة المرور."
    );
  }

  if (lecture.visibility === "attendees_only" && !isOwner) {
    if (!user) {
      return err("UNAUTHORIZED", "سجّل دخولك أولاً للتحقق من حضورك في الحصة.");
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, school_id, email, is_active")
      .eq("id", user.id)
      .maybeSingle();

    const isAdmin = canAdministerSchool(profile, school.id);

    if (!isAdmin) {
      if (!lecture.session_id) {
        return err("FORBIDDEN", "لم يتم ربط هذه المحاضرة بحصة محددة.");
      }

      const { data: checkedBooking } = await supabase
        .from("bookings")
        .select("id")
        .eq("session_id", lecture.session_id)
        .eq("student_id", user.id)
        .eq("status", "checked_in")
        .maybeSingle();

      if (!checkedBooking) {
        return err(
          "ELIGIBILITY_DENIED",
          "هذه المحاضرة متاحة فقط للطلاب الذين سجل المعلم حضورهم في الحصة."
        );
      }
    }
  }

  const { data: media } = await supabase
    .from("lecture_media")
    .select("external_video_url")
    .eq("lecture_id", lecture.id)
    .maybeSingle();

  if (!media?.external_video_url) {
    return err("NOT_FOUND", "لم يتم العثور على رابط الفيديو لهذه المحاضرة.");
  }

  const resolved = resolveExternalVideoEmbed(media.external_video_url);
  if (!resolved) {
    return err("VALIDATION_ERROR", "رابط الفيديو غير مدعوم.");
  }

  return ok({
    lectureId: lecture.id,
    titleAr: lecture.title_ar,
    kind: resolved.kind,
    src: resolved.src,
  });
}

export async function getSecretLecturePreviewAction(
  schoolSlug: string,
  shareToken: string
): Promise<ActionResult<SecretLecturePreviewData>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_secret_lecture_preview", {
    p_school_slug: schoolSlug.trim().toLowerCase(),
    p_share_token: shareToken.trim(),
  });

  if (error || !data) {
    return err("NOT_FOUND", "تعذر التحقق من رابط المحاضرة.");
  }

  const result = data as SecretLecturePreviewRpcResult;
  if (!result.found) {
    return err("NOT_FOUND", "الرابط غير صحيح أو لم تعد المحاضرة متاحة.");
  }

  return ok({
    found: true,
    lectureId: result.lecture_id,
    titleAr: result.title_ar,
    descriptionAr: result.description_ar,
    visibility: result.visibility,
    durationMinutes: result.duration_minutes,
    createdAt: result.created_at,
    schoolNameAr: result.school_name_ar,
    schoolSlug: result.school_slug,
    subjectNameAr: result.subject_name_ar,
    teacherCode: result.teacher_code,
    specialtyAr: result.specialty_ar,
    alreadyUnlocked: result.already_unlocked,
  });
}

export async function unlockSecretLectureAction(
  rawInput: z.infer<typeof unlockSecretSchema>
): Promise<ActionResult<PlaybackMediaPayload>> {
  const parsed = unlockSecretSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "كلمة المرور مطلوبة.");
  }

  const clientIp = await getClientIpHint();
  const rl = await checkRateLimit(
    `secret-lecture:${clientIp}:${parsed.data.schoolSlug}:${parsed.data.shareToken}`,
    { limit: 10, windowMs: 300_000, prefix: "madrasaty:secret" }
  );

  if (!rl.allowed) {
    return err(
      "RATE_LIMITED",
      "تم تجاوز الحد المسموح لمحاولات كلمة المرور. انتظر بضع دقائق ثم أعد المحاولة."
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("unlock_secret_lecture", {
    p_school_slug: parsed.data.schoolSlug.trim().toLowerCase(),
    p_share_token: parsed.data.shareToken.trim(),
    p_password: parsed.data.password,
  });

  if (error || !data) {
    return err("INTERNAL_ERROR", "تعذر التحقق من كلمة المرور الآن.");
  }

  const res = data as UnlockSecretLectureRpcResult;
  if (!res.ok) {
    return err(res.code === "invalid_password" ? "FORBIDDEN" : "NOT_FOUND", res.message_ar);
  }

  if (res.external_video_url) {
    const resolved = resolveExternalVideoEmbed(res.external_video_url);
    if (!resolved) {
      return err("VALIDATION_ERROR", "رابط الفيديو المرتبط غير صالح.");
    }
    return ok({
      lectureId: res.lecture_id,
      titleAr: "المحاضرة المسجلة",
      kind: resolved.kind,
      src: resolved.src,
    });
  }

  return err("NOT_FOUND", "لا يوجد رابط فيديو مرتبط بهذه المحاضرة.");
}

const getPublicGlobalLecturesSnapshotCached = unstable_cache(
  async () => {
    const env = getPublicEnv();
    const anonSupabase = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const [schoolsRes, gradesRes, tracksRes, tsRes, subjectsRes, lecturesRes] =
      await Promise.all([
        anonSupabase
          .from("schools")
          .select("id, slug, name_ar")
          .eq("is_active", true)
          .order("created_at", { ascending: true }),
        anonSupabase
          .from("academic_grades")
          .select("id, school_id, code, name_ar, stage_code, education_system, sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        anonSupabase
          .from("academic_tracks")
          .select("id, school_id, grade_id, code, icon_key, name_ar, sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        anonSupabase.from("track_subjects").select("track_id, subject_id"),
        anonSupabase
          .from("subjects")
          .select("id, school_id, grade_id, name_ar, subject_type")
          .eq("is_active", true)
          .order("name_ar"),
        anonSupabase
          .from("lectures")
          .select(
            `
            id,
            school_id,
            title_ar,
            description_ar,
            visibility,
            subject_id,
            session_id,
            teacher_id,
            duration_minutes,
            created_at,
            sessions!lectures_session_id_fkey(title_ar, starts_at),
            lecture_media(external_video_url)
          `
          )
          .eq("is_published", true)
          .in("visibility", ["public", "attendees_only"])
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

    const rawLectures = (lecturesRes.data ?? []) as Array<{
      id: string;
      school_id: string;
      title_ar: string;
      description_ar: string | null;
      visibility: LectureVisibility;
      subject_id: string;
      session_id: string | null;
      teacher_id: string;
      duration_minutes: number | null;
      created_at: string;
      sessions: { title_ar: string; starts_at: string } | null;
      lecture_media:
        | { external_video_url: string | null }
        | Array<{ external_video_url: string | null }>
        | null;
    }>;

    const teacherIds = [...new Set(rawLectures.map((l) => l.teacher_id))];
    const teacherEntries: Array<[string, string]> = [];
    if (teacherIds.length > 0) {
      const [{ data: tpRows }, { data: profRows }] = await Promise.all([
        anonSupabase
          .from("teacher_profiles")
          .select("id, teacher_code, specialty_ar")
          .in("id", teacherIds),
        anonSupabase
          .from("profiles")
          .select("id, full_name")
          .in("id", teacherIds),
      ]);
      const nameMap = new Map((profRows ?? []).map((p) => [p.id, p.full_name]));
      for (const row of tpRows ?? []) {
        const fullName = nameMap.get(row.id);
        teacherEntries.push([
          row.id,
          fullName
            ? `${fullName} · ${row.specialty_ar}`
            : `${row.teacher_code} · ${row.specialty_ar}`,
        ]);
      }
    }

    return {
      schools: schoolsRes.data ?? [],
      grades: gradesRes.data ?? [],
      tracks: tracksRes.data ?? [],
      trackSubjects: tsRes.data ?? [],
      subjects: subjectsRes.data ?? [],
      rawLectures,
      teacherEntries,
    };
  },
  ["lectures:v2:global-snapshot"],
  { revalidate: 60, tags: ["lectures", "catalog"] }
);

/**
 * Loads published lectures across ALL active schools for /lectures
 * using cached public catalog metadata and live per-user authorization checks.
 */
export async function getAllSchoolsLecturesCatalog(): Promise<
  ActionResult<GlobalLecturesCatalogData>
> {
  const user = await getAuthenticatedUser();

  let userProfile: {
    readonly role: string;
    readonly school_id: string | null;
    readonly email: string | null;
    readonly is_active: boolean;
  } | null = null;
  let checkedInSessionIds = new Set<string>();
  let approvedTeacherSchools = new Set<string>();

  const snapshotPromise = getPublicGlobalLecturesSnapshotCached();

  if (user) {
    const supabase = await createSupabaseServerClient();
    const [{ data: profile }, { data: checkedBookings }, { data: memberships }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("role, school_id, email, is_active")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("bookings")
          .select("session_id")
          .eq("student_id", user.id)
          .eq("status", "checked_in"),
        supabase
          .from("teacher_school_memberships")
          .select("school_id")
          .eq("teacher_id", user.id)
          .eq("status", "approved"),
      ]);
    userProfile = profile
      ? { ...profile, email: profile.email ?? user.email ?? null }
      : null;
    checkedInSessionIds = new Set(
      (checkedBookings ?? []).map((b) => b.session_id)
    );
    approvedTeacherSchools = new Set(
      (memberships ?? []).map((m) => m.school_id)
    );
  }

  const snapshot = await snapshotPromise;

  const schoolMap = new Map(snapshot.schools.map((s) => [s.id, s]));
  const gradeById = new Map(snapshot.grades.map((g) => [g.id, g]));
  const trackById = new Map(snapshot.tracks.map((t) => [t.id, t]));

  const uniqueGradesMap = new Map<
    string,
    {
      readonly code: string;
      readonly nameAr: string;
      readonly stageCode: StageCode;
      readonly educationSystem: EducationSystem | null;
      readonly sortOrder: number;
    }
  >();
  for (const g of snapshot.grades) {
    if (!uniqueGradesMap.has(g.code)) {
      uniqueGradesMap.set(g.code, {
        code: g.code,
        nameAr: g.name_ar,
        stageCode: g.stage_code,
        educationSystem: g.education_system,
        sortOrder: g.sort_order,
      });
    }
  }

  const uniqueTracksMap = new Map<
    string,
    { code: string; nameAr: string; gradeCode: string }
  >();
  for (const t of snapshot.tracks) {
    const g = gradeById.get(t.grade_id);
    if (!g) continue;
    const canonicalCode = getTrackStyle(t.code || t.icon_key).code;
    const trackKey = `${g.code}:${canonicalCode}`;
    if (!uniqueTracksMap.has(trackKey)) {
      uniqueTracksMap.set(trackKey, {
        code: canonicalCode,
        nameAr: t.name_ar,
        gradeCode: g.code,
      });
    }
  }

  const trackCodesBySubjectId = new Map<string, Set<string>>();
  for (const row of snapshot.trackSubjects) {
    const t = trackById.get(row.track_id);
    if (!t) continue;
    const canonicalCode = getTrackStyle(t.code || t.icon_key).code;
    const set = trackCodesBySubjectId.get(row.subject_id) ?? new Set<string>();
    set.add(canonicalCode);
    trackCodesBySubjectId.set(row.subject_id, set);
  }

  const subjectById = new Map(snapshot.subjects.map((s) => [s.id, s]));

  // Pre-populate all active K-12 subjects grouped cleanly per grade + subject name
  const uniqueSubjectsMap = new Map<
    string,
    {
      key: string;
      nameAr: string;
      gradeCode: string;
      stageCode: StageCode;
      educationSystem: EducationSystem | null;
      trackCodes: Set<string>;
      isCommonSubject: boolean;
    }
  >();
  for (const s of snapshot.subjects) {
    const g = gradeById.get(s.grade_id);
    if (!g) continue;
    const key = `${g.code}::${s.name_ar.trim()}`;
    const isCommonSubject = s.subject_type === "common";
    const mapped = trackCodesBySubjectId.get(s.id) ?? new Set<string>();
    const existing = uniqueSubjectsMap.get(key) ?? {
      key,
      nameAr: s.name_ar,
      gradeCode: g.code,
      stageCode: g.stage_code,
      educationSystem: g.education_system,
      trackCodes: new Set<string>(),
      isCommonSubject,
    };
    for (const c of mapped) existing.trackCodes.add(c);
    uniqueSubjectsMap.set(key, existing);
  }

  const rawLectures = snapshot.rawLectures;
  const teacherCodeMap = new Map<string, string>(snapshot.teacherEntries);

  const isSuper = isVerifiedSuperAdmin(userProfile);

  const lectures: GlobalLectureCardItem[] = [];

  for (const l of rawLectures) {
    const school = schoolMap.get(l.school_id);
    if (!school) continue;

    const subj = subjectById.get(l.subject_id);
    const gradeMeta = subj ? gradeById.get(subj.grade_id) : undefined;
    const subjectNameAr = subj?.name_ar ?? "مادة دراسية";
    const gradeCode = gradeMeta?.code ?? "SEC_2_BACC";
    const gradeNameAr = gradeMeta?.name_ar ?? "الصف الثاني الثانوي";
    const stageCode: StageCode = gradeMeta?.stage_code ?? "secondary";
    const educationSystem: EducationSystem | null = gradeMeta?.education_system ?? null;
    const subjectKey = `${gradeCode}::${subjectNameAr.trim()}`;
    const isCommonSubject = subj?.subject_type === "common";
    const mappedTrackCodes = [...(trackCodesBySubjectId.get(l.subject_id) ?? [])];
    const trackNamesAr = mappedTrackCodes
      .map((code) => uniqueTracksMap.get(`${gradeCode}:${code}`)?.nameAr)
      .filter((v): v is string => Boolean(v));

    const existingSubj = uniqueSubjectsMap.get(subjectKey) ?? {
      key: subjectKey,
      nameAr: subjectNameAr,
      gradeCode,
      stageCode,
      educationSystem,
      trackCodes: new Set<string>(),
      isCommonSubject,
    };
    for (const c of mappedTrackCodes) existingSubj.trackCodes.add(c);
    uniqueSubjectsMap.set(subjectKey, existingSubj);

    const isOwner = Boolean(user && l.teacher_id === user.id);
    const isSchoolPrivileged =
      isSuper ||
      canAdministerSchool(userProfile, school.id) ||
      approvedTeacherSchools.has(school.id);
    const hasAttended = Boolean(
      l.session_id && checkedInSessionIds.has(l.session_id)
    );
    const media = Array.isArray(l.lecture_media)
      ? l.lecture_media[0]
      : l.lecture_media;
    const resolved = media?.external_video_url
      ? resolveExternalVideoEmbed(media.external_video_url)
      : null;

    let canWatch = false;
    let accessReasonAr = "";
    let requiresLoginToCheck = false;

    if (l.visibility === "public") {
      canWatch = true;
      accessReasonAr = "متاحة للمشاهدة للجميع";
    } else if (isOwner || isSchoolPrivileged) {
      canWatch = true;
      accessReasonAr = "صلاحية معلم / إدارة المدرسة";
    } else if (!user) {
      canWatch = false;
      requiresLoginToCheck = true;
      accessReasonAr = "سجّل دخولك أولاً للتحقق من حضورك في الحصة";
    } else if (hasAttended) {
      canWatch = true;
      accessReasonAr = "مفتوحة لك لأن المعلم سجّل حضورك ✓";
    } else {
      canWatch = false;
      accessReasonAr = "متاحة فقط للطلاب الذين سُجّل حضورهم في هذه الحصة";
    }

    lectures.push({
      id: l.id,
      schoolId: school.id,
      schoolSlug: school.slug,
      schoolNameAr: school.name_ar,
      titleAr: l.title_ar,
      descriptionAr: l.description_ar,
      visibility: l.visibility,
      subjectId: l.subject_id,
      subjectKey,
      subjectNameAr,
      gradeCode,
      gradeNameAr,
      stageCode,
      educationSystem,
      trackCodes: mappedTrackCodes,
      trackNamesAr,
      isCommonSubject,
      teacherCode: teacherCodeMap.get(l.teacher_id) ?? "معلم المادة",
      sessionId: l.session_id,
      sessionTitleAr: l.sessions?.title_ar ?? null,
      sessionStartsAt: l.sessions?.starts_at ?? null,
      durationMinutes: l.duration_minutes,
      providerLabelAr: resolved?.providerLabelAr ?? "رابط فيديو",
      createdAt: l.created_at,
      canWatch,
      accessReasonAr,
      requiresLoginToCheck,
    });
  }

  return ok({
    isAuthenticated: Boolean(user),
    grades: [...uniqueGradesMap.values()].sort((a, b) => a.sortOrder - b.sortOrder),
    tracks: [...uniqueTracksMap.values()],
    subjects: [...uniqueSubjectsMap.values()].map((s) => ({
      key: s.key,
      nameAr: s.nameAr,
      gradeCode: s.gradeCode,
      stageCode: s.stageCode,
      educationSystem: s.educationSystem,
      trackCodes: [...s.trackCodes],
      isCommonSubject: s.isCommonSubject,
    })),
    lectures,
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAdministerSchool, isVerifiedSuperAdmin } from "@/application/auth/guards";
import { ok, err, type ActionResult } from "@/domain/common/result";
import { evaluateStudentSubjectEligibility } from "@/domain/academic/eligibility";
import type { EducationSystem, StageCode, SubjectCategory } from "@/domain/academic/schemas";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { verifyTurnstileToken } from "@/infrastructure/security/turnstile";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";
import { getSchoolCatalogBySlug } from "@/infrastructure/supabase/catalog";
import type {
  BookingAttendanceFlag,
  BookingStatus,
  SessionStatus,
  SubjectType,
} from "@/infrastructure/supabase/database.types";

const SUBJECT_CATEGORY_MAP: Record<SubjectType, SubjectCategory> = {
  common: "COMMON",
  track_core: "TRACK_CORE",
  track_elective: "TRACK_ELECTIVE",
};

const schoolSlugSchema = z.string().trim().min(1).max(80);

const bookSeatInputSchema = z.object({
  sessionId: z.string().uuid("معرّف الحصة غير صالح."),
  schoolSlug: z.string().trim().min(1).max(80).optional(),
  turnstileToken: z.string().trim().min(1).optional(),
});

const cancelBookingInputSchema = z.object({
  bookingId: z.string().uuid("معرّف الحجز غير صالح."),
  schoolSlug: z.string().trim().min(1).max(80).optional(),
});

export interface StudentPortalEnrollment {
  readonly id: string;
  readonly gradeId: string;
  readonly gradeCode: string;
  readonly stageCode: StageCode;
  readonly educationSystem: EducationSystem | null;
  readonly trackId: string;
  readonly trackCode: string;
  readonly trackNameAr: string;
  readonly gradeNameAr: string;
  readonly selectedElectiveSubjectId: string | null;
  readonly selectedSpecializationNameAr: string | null;
  readonly isActive: boolean;
}

export interface StudentPortalSession {
  readonly id: string;
  readonly subjectId: string;
  readonly isEligible: boolean;
  readonly isNonGraded: boolean;
  readonly titleAr: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly maxCapacity: number | null;
  readonly bookedSeatsCount: number;
  readonly status: SessionStatus;
  readonly deliveryMode: "in_person" | "online";
  readonly meetingUrl: string | null;
  readonly hallNameAr: string;
  readonly subjectNameAr: string;
  readonly teacherSpecialtyAr: string;
}

export interface StudentPortalBooking {
  readonly id: string;
  readonly sessionId: string;
  readonly status: BookingStatus;
  readonly attendanceFlag: BookingAttendanceFlag;
  readonly lateMinutes: number;
  readonly seatNumber: string | null;
  readonly waitlistPosition: number | null;
  readonly bookedAt: string;
  readonly sessionTitleAr: string;
  readonly sessionStartsAt: string;
  readonly sessionEndsAt: string;
  readonly deliveryMode: "in_person" | "online";
  readonly meetingUrl: string | null;
  readonly hallNameAr: string;
  readonly subjectNameAr: string;
  readonly isNonGraded: boolean;
  readonly teacherSpecialtyAr: string;
}

export interface StudentPortalNotification {
  readonly id: string;
  readonly type: string;
  readonly titleAr: string;
  readonly bodyAr: string;
  readonly isRead: boolean;
  readonly createdAt: string;
}

export interface StudentPortalData {
  readonly studentName: string;
  readonly enrollment: StudentPortalEnrollment | null;
  readonly eligibleSubjectIds: readonly string[];
  readonly sessions: readonly StudentPortalSession[];
  readonly bookings: readonly StudentPortalBooking[];
  readonly notifications: readonly StudentPortalNotification[];
}

/**
 * Loads the student's 2nd Secondary Baccalaureate enrollment, eligible sessions,
 * bookings, and notifications cleanly without legacy prices or deductions.
 */
export async function getStudentPortalData(
  schoolSlug: string
): Promise<ActionResult<StudentPortalData>> {
  const parsedSlug = schoolSlugSchema.safeParse(schoolSlug);
  if (!parsedSlug.success) {
    return err("VALIDATION_ERROR", "رابط المدرسة غير صالح.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول لمتابعة الحجز.");
  }

  const supabase = await createSupabaseServerClient();

  const [catalog, { data: profile }] = await Promise.all([
    getSchoolCatalogBySlug(parsedSlug.data).catch(() => null),
    supabase
      .from("profiles")
      .select("id, role, school_id, full_name, email, is_active")
      .eq("id", user.id)
      .single(),
  ]);

  const school = catalog?.school ?? null;
  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة أو غير مفعلة.");
  }

  if (!profile) {
    return err("FORBIDDEN", "يرجى استكمال ملفك الشخصي أولاً.");
  }

  if (!profile.is_active) {
    return err("FORBIDDEN", "هذا الحساب غير مفعل حالياً.");
  }

  const isSuper = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? user.email,
  });

  let isApprovedTeacherForSchool = false;
  if (profile.role === "teacher") {
    const { data: membership } = await supabase
      .from("teacher_school_memberships")
      .select("status")
      .eq("teacher_id", user.id)
      .eq("school_id", school.id)
      .maybeSingle();
    isApprovedTeacherForSchool = membership?.status === "approved";
  }

  const isPrivilegedViewer =
    isSuper ||
    isApprovedTeacherForSchool ||
    canAdministerSchool(profile, school.id);

  if (profile.role !== "student" && !isPrivilegedViewer) {
    return err("FORBIDDEN", "صلاحية الوصول غير متاحة لهذا الحساب.");
  }

  if (
    profile.role === "student" &&
    profile.school_id !== null &&
    profile.school_id !== school.id
  ) {
    return err("FORBIDDEN", "حسابك مسجل في مدرسة أخرى. يمكنك تعديل المدرسة من إعدادات الحساب.");
  }

  const cutoffIso = new Date(Date.now() - 2 * 3_600_000).toISOString();

  const [
    { data: enrollmentRow },
    { data: sessionRows, error: sessionsError },
    { data: bookingRows },
    { data: notificationRows },
  ] = await Promise.all([
    profile.role === "student"
      ? supabase
          .from("student_enrollments")
          .select(`
            id, grade_id, track_id, selected_elective_subject_id, is_active,
            academic_grades!student_enrollments_grade_id_fkey ( code, name_ar, stage_code, education_system ),
            academic_tracks!student_enrollments_track_id_fkey ( code, name_ar )
          `)
          .eq("student_id", user.id)
          .eq("school_id", school.id)
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("sessions")
      .select(`
        id, subject_id, title_ar, starts_at, ends_at, max_capacity, booked_seats_count, status,
        delivery_mode,
        halls!sessions_hall_id_fkey ( name_ar ),
        subjects!sessions_subject_id_fkey ( name_ar, grade_id, elective_group_code ),
        teacher_profiles!sessions_teacher_id_fkey ( specialty_ar )
      `)
      .eq("school_id", school.id)
      .in("status", ["scheduled", "full", "ongoing"])
      .gte("ends_at", cutoffIso)
      .order("starts_at", { ascending: true })
      .limit(200),
    profile.role === "student"
      ? supabase
          .from("bookings")
          .select(`
            id, session_id, status, attendance_flag, late_minutes, seat_number, waitlist_position, booked_at,
            sessions!bookings_session_id_fkey (
              title_ar, starts_at, ends_at, delivery_mode,
              halls!sessions_hall_id_fkey ( name_ar ),
              subjects!sessions_subject_id_fkey ( name_ar, elective_group_code ),
              teacher_profiles!sessions_teacher_id_fkey ( specialty_ar )
            )
          `)
          .eq("student_id", user.id)
          .eq("school_id", school.id)
          .order("booked_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] }),
    profile.role === "student"
      ? supabase
          .from("notifications")
          .select("id, type, title_ar, body_ar, is_read, created_at")
          .eq("recipient_id", user.id)
          .eq("school_id", school.id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
  ]);

  if (sessionsError) {
    return err("INTERNAL_ERROR", sessionsError.message);
  }

  const activeGradeId = enrollmentRow?.grade_id ?? null;
  const subjectRows = catalog
    ? catalog.subjects.filter((s) => !activeGradeId || s.grade_id === activeGradeId)
    : [];
  const trackSubjectRows = catalog?.trackSubjects ?? [];
  const trackRows = catalog
    ? catalog.tracks.filter((t) => !activeGradeId || t.grade_id === activeGradeId)
    : [];

  let enrollment: StudentPortalEnrollment | null = null;
  let eligibleSet = new Set<string>();

  if (enrollmentRow) {
    const gradeMeta = enrollmentRow.academic_grades as unknown as {
      code: string;
      name_ar: string;
      stage_code: StageCode;
      education_system: EducationSystem | null;
    } | null;
    const trackMeta = enrollmentRow.academic_tracks as unknown as {
      code: string;
      name_ar: string;
    } | null;
    const chosenSpec = (subjectRows ?? []).find(
      (s) => s.id === enrollmentRow.selected_elective_subject_id
    );

    enrollment = {
      id: enrollmentRow.id,
      gradeId: enrollmentRow.grade_id,
      gradeCode: gradeMeta?.code ?? "",
      stageCode: gradeMeta?.stage_code ?? "secondary",
      educationSystem: gradeMeta?.education_system ?? null,
      trackId: enrollmentRow.track_id,
      trackCode: trackMeta?.code ?? "",
      trackNameAr: trackMeta?.name_ar ?? "",
      gradeNameAr: gradeMeta?.name_ar ?? "",
      selectedElectiveSubjectId: enrollmentRow.selected_elective_subject_id,
      selectedSpecializationNameAr: chosenSpec?.name_ar ?? null,
      isActive: enrollmentRow.is_active,
    };

    const domainTrackRow = (trackRows ?? []).find((t) => t.id === enrollmentRow.track_id);
    const trackSubjectRules = (trackSubjectRows ?? [])
      .filter((ts) => ts.track_id === enrollmentRow.track_id)
      .map((ts) => ({
        schoolId: ts.school_id,
        gradeId: enrollmentRow.grade_id,
        trackId: ts.track_id,
        subjectId: ts.subject_id,
        isElective: !ts.is_mandatory,
        electiveGroup: ts.elective_group_code ?? "TRACK_SPEC",
      }));

    const selectedElectives: Record<string, string> = enrollmentRow.selected_elective_subject_id
      ? {
          TRACK_SPEC: enrollmentRow.selected_elective_subject_id,
          SECOND_LANG: enrollmentRow.selected_elective_subject_id,
        }
      : {};

    const domainEnrollment = {
      id: enrollmentRow.id,
      schoolId: school.id,
      studentId: user.id,
      gradeId: enrollmentRow.grade_id,
      trackId: enrollmentRow.track_id,
      secondLanguageSubjectId: enrollmentRow.selected_elective_subject_id,
      selectedElectives,
      isActive: enrollmentRow.is_active,
    };

    const domainTrack = domainTrackRow
      ? {
          id: domainTrackRow.id,
          schoolId: domainTrackRow.school_id,
          gradeId: domainTrackRow.grade_id,
          code: domainTrackRow.code,
          nameAr: domainTrackRow.name_ar,
          nameEn: domainTrackRow.name_en ?? undefined,
          isActive: domainTrackRow.is_active,
        }
      : undefined;

    for (const s of subjectRows ?? []) {
      const decision = evaluateStudentSubjectEligibility({
        enrollment: domainEnrollment,
        subject: {
          id: s.id,
          schoolId: s.school_id,
          gradeId: s.grade_id,
          code: s.code,
          nameAr: s.name_ar,
          nameEn: s.name_en ?? undefined,
          category: SUBJECT_CATEGORY_MAP[s.subject_type],
          isActive: s.is_active,
        },
        trackSubjectRules,
        track: domainTrack,
      });
      if (decision.eligible) {
        eligibleSet.add(s.id);
      }
    }
  } else if (isPrivilegedViewer) {
    eligibleSet = new Set((subjectRows ?? []).map((s) => s.id));
  }

  const confirmedSessionIds = new Set(
    (bookingRows ?? [])
      .filter((b) => b.status === "confirmed" || b.status === "checked_in")
      .map((b) => b.session_id)
  );

  const allowedGradeSubjectIds = new Set((subjectRows ?? []).map((s) => s.id));

  // SEC-12: Fetch protected meeting links strictly from RLS-gated `session_meeting_links`
  const onlineSessionIdSet = new Set<string>();
  for (const row of sessionRows ?? []) {
    if (row.delivery_mode === "online") {
      onlineSessionIdSet.add(row.id);
    }
  }
  for (const b of bookingRows ?? []) {
    const sess = b.sessions as unknown as { delivery_mode?: "in_person" | "online" } | null;
    if (sess?.delivery_mode === "online") {
      onlineSessionIdSet.add(b.session_id);
    }
  }

  const meetingUrlBySessionId = new Map<string, string>();
  if (onlineSessionIdSet.size > 0) {
    const { data: linkRows } = await supabase
      .from("session_meeting_links")
      .select("session_id, meeting_url")
      .in("session_id", Array.from(onlineSessionIdSet));
    for (const link of linkRows ?? []) {
      meetingUrlBySessionId.set(link.session_id, link.meeting_url);
    }
  }

  const sessions: StudentPortalSession[] = (sessionRows ?? [])
    .filter((row) => allowedGradeSubjectIds.size === 0 || allowedGradeSubjectIds.has(row.subject_id))
    .map((row) => {
      const hall = row.halls as unknown as { name_ar: string } | null;
      const subject = row.subjects as unknown as {
        name_ar: string;
        elective_group_code: string | null;
      } | null;
      const teacher = row.teacher_profiles as unknown as { specialty_ar: string } | null;
      const deliveryMode = row.delivery_mode ?? "in_person";
      const canSeeMeetingUrl = isPrivilegedViewer || confirmedSessionIds.has(row.id);

      return {
        id: row.id,
        subjectId: row.subject_id,
        isEligible: eligibleSet.has(row.subject_id),
        isNonGraded: subject?.elective_group_code === "NON_GRADED",
        titleAr: row.title_ar,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        maxCapacity: row.max_capacity,
        bookedSeatsCount: row.booked_seats_count,
        status: row.status,
        deliveryMode,
        meetingUrl:
          deliveryMode === "online" && canSeeMeetingUrl
            ? (meetingUrlBySessionId.get(row.id) ?? null)
            : null,
        hallNameAr:
          deliveryMode === "online" ? "بث مباشر أونلاين" : (hall?.name_ar ?? ""),
        subjectNameAr: subject?.name_ar ?? "",
        teacherSpecialtyAr: teacher?.specialty_ar ?? "معلم المادة",
      };
    });

  const bookings: StudentPortalBooking[] = (bookingRows ?? []).map((b) => {
    const sess = b.sessions as unknown as {
      title_ar: string;
      starts_at: string;
      ends_at: string;
      delivery_mode: "in_person" | "online";
      halls: { name_ar: string } | null;
      subjects: { name_ar: string; elective_group_code: string | null } | null;
      teacher_profiles: { specialty_ar: string } | null;
    } | null;
    const deliveryMode = sess?.delivery_mode ?? "in_person";
    const isAdmitted = b.status === "confirmed" || b.status === "checked_in";

    return {
      id: b.id,
      sessionId: b.session_id,
      status: b.status,
      attendanceFlag: (b.attendance_flag ?? "on_time") as BookingAttendanceFlag,
      lateMinutes: b.late_minutes ?? 0,
      seatNumber: b.seat_number,
      waitlistPosition: b.waitlist_position,
      bookedAt: b.booked_at,
      sessionTitleAr: sess?.title_ar ?? "",
      sessionStartsAt: sess?.starts_at ?? b.booked_at,
      sessionEndsAt: sess?.ends_at ?? b.booked_at,
      deliveryMode,
      meetingUrl:
        deliveryMode === "online" && isAdmitted
          ? (meetingUrlBySessionId.get(b.session_id) ?? null)
          : null,
      hallNameAr:
        deliveryMode === "online"
          ? "بث مباشر أونلاين"
          : (sess?.halls?.name_ar ?? ""),
      subjectNameAr: sess?.subjects?.name_ar ?? "",
      isNonGraded: sess?.subjects?.elective_group_code === "NON_GRADED",
      teacherSpecialtyAr: sess?.teacher_profiles?.specialty_ar ?? "معلم المادة",
    };
  });

  const notifications: StudentPortalNotification[] = (notificationRows ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    titleAr: n.title_ar,
    bodyAr: n.body_ar,
    isRead: n.is_read,
    createdAt: n.created_at,
  }));

  return ok({
    studentName: profile.full_name,
    enrollment,
    eligibleSubjectIds: Array.from(eligibleSet),
    sessions,
    bookings,
    notifications,
  });
}

export async function bookStudentSeatAction(input: {
  sessionId: string;
  schoolSlug?: string;
  turnstileToken?: string;
}): Promise<
  ActionResult<{
    status: "confirmed" | "waitlisted";
    bookingId: string;
    seatNumber: string | null;
    waitlistPosition: number | null;
  }>
> {
  const parsed = bookSeatInputSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "بيانات الحجز غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً لحجز مكانك.");
  }

  const clientIp = await getClientIpHint();
  const turnstileRes = await verifyTurnstileToken(parsed.data.turnstileToken, {
    remoteIp: clientIp,
  });
  if (!turnstileRes.ok) {
    return err("FORBIDDEN", "فشل التحقق الأمني، يرجى إعادة المحاولة.");
  }

  const rateLimit = await checkRateLimit(`booking:reserve:${user.id}`);
  if (!rateLimit.allowed) {
    return err("RATE_LIMITED", "لقد قمت بعدة محاولات سريعة، يرجى الانتظار قليلاً.");
  }

  const supabase = await createSupabaseServerClient();

  const { data: rpcResult, error: rpcError } = await supabase.rpc(
    "reserve_student_seat",
    {
      p_session_id: parsed.data.sessionId,
    }
  );

  if (rpcError || !rpcResult) {
    return err("INTERNAL_ERROR", rpcError?.message ?? "حدث خطأ غير متوقع أثناء الحجز.");
  }

  if (!rpcResult.ok) {
    const codeMap: Record<
      string,
      "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "SCHEDULE_CONFLICT" | "ELIGIBILITY_DENIED"
    > = {
      unauthenticated: "UNAUTHORIZED",
      profile_inactive: "FORBIDDEN",
      student_role_required: "FORBIDDEN",
      onboarding_incomplete: "FORBIDDEN",
      session_not_found: "NOT_FOUND",
      cross_tenant_forbidden: "FORBIDDEN",
      session_not_bookable: "SCHEDULE_CONFLICT",
      enrollment_missing: "ELIGIBILITY_DENIED",
      ineligible_subject: "ELIGIBILITY_DENIED",
      already_booked: "SCHEDULE_CONFLICT",
      student_time_overlap: "SCHEDULE_CONFLICT",
    };

    return err(codeMap[rpcResult.code] ?? "FORBIDDEN", rpcResult.message_ar);
  }

  if (parsed.data.schoolSlug) {
    revalidatePath(`/s/${parsed.data.schoolSlug}/student`);
    revalidatePath(`/s/${parsed.data.schoolSlug}/student/schedule`);
    revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  }

  return ok({
    status: rpcResult.status,
    bookingId: rpcResult.booking_id,
    seatNumber: rpcResult.seat_number,
    waitlistPosition: rpcResult.waitlist_position,
  });
}

export async function cancelStudentBookingAction(input: {
  bookingId: string;
  schoolSlug?: string;
}): Promise<ActionResult<{ cancelled: true; promotedBookingId: string | null }>> {
  const parsed = cancelBookingInputSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "بيانات الإلغاء غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();

  const { data: rpcResult, error: rpcError } = await supabase.rpc(
    "cancel_student_booking",
    {
      p_booking_id: parsed.data.bookingId,
    }
  );

  if (rpcError || !rpcResult) {
    return err("INTERNAL_ERROR", rpcError?.message ?? "حدث خطأ غير متوقع أثناء الإلغاء.");
  }

  if (!rpcResult.ok) {
    return err("FORBIDDEN", rpcResult.message_ar);
  }

  if (parsed.data.schoolSlug) {
    revalidatePath(`/s/${parsed.data.schoolSlug}/student`);
    revalidatePath(`/s/${parsed.data.schoolSlug}/student/schedule`);
    revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  }

  return ok({
    cancelled: true,
    promotedBookingId: rpcResult.promoted_booking_id,
  });
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<ActionResult<{ read: true }>> {
  if (!z.string().uuid().safeParse(notificationId).success) {
    return err("VALIDATION_ERROR", "معرّف الإشعار غير صالح.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("id", notificationId)
    .eq("recipient_id", user.id);

  if (error) {
    return err("INTERNAL_ERROR", error.message);
  }

  return ok({ read: true });
}

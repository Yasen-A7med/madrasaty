"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { GRADE_CODES } from "@/domain/academic/schemas";
import {
  computeCairoRecurringSchedule,
  doBufferedSessionsOverlap,
  findNextFreeSessionSlot,
} from "@/domain/booking/time-slots";
import { err, ok, type ActionResult } from "@/domain/common/result";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

const baseSessionSchemaFields = {
  schoolSlug: z.string().min(1),
  hallId: z.string().uuid("معرّف القاعة غير صالح").nullable().optional(),
  subjectId: z.string().uuid("معرّف المادة غير صالح"),
  titleAr: z.string().trim().min(2, "عنوان الحصة مطلوب").max(160),
  startsAtIso: z.string().datetime({ offset: true, message: "توقيت البداية غير صالح" }),
  durationMinutes: z.number().int().min(15).max(480),
  maxCapacity: z.number().int().min(1).max(100000).nullable().optional(),
  deliveryMode: z.enum(["in_person", "online"]).default("in_person"),
  meetingUrl: z.string().trim().max(500).nullable().optional(),
};

function validateDeliveryRules(
  data: {
    deliveryMode: "in_person" | "online";
    hallId?: string | null;
    maxCapacity?: number | null;
    meetingUrl?: string | null;
  },
  ctx: z.RefinementCtx
) {
  if (data.deliveryMode === "in_person") {
    if (!data.hallId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "يرجى اختيار القاعة للحصة الحضورية.",
        path: ["hallId"],
      });
    }
    if (
      data.maxCapacity !== undefined &&
      data.maxCapacity !== null &&
      (data.maxCapacity < 10 || data.maxCapacity > 500)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "سعة القاعة الحضورية يجب أن تكون بين ١٠ و ٥٠٠ طالب.",
        path: ["maxCapacity"],
      });
    }
  }

  if (
    data.deliveryMode === "online" &&
    data.meetingUrl &&
    data.meetingUrl.trim().length > 0 &&
    !data.meetingUrl.trim().startsWith("https://")
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "رابط البث الأونلاين يجب أن يبدأ بـ https://",
      path: ["meetingUrl"],
    });
  }
}

const createSessionSchema = z
  .object(baseSessionSchemaFields)
  .superRefine((data, ctx) => validateDeliveryRules(data, ctx));

const createSessionSeriesSchema = z
  .object({
    ...baseSessionSchemaFields,
    recurrenceWeeks: z.number().int().min(1).max(52),
  })
  .superRefine((data, ctx) => validateDeliveryRules(data, ctx));

const cancelSessionSchema = z.object({
  schoolSlug: z.string().min(1),
  sessionId: z.string().uuid("معرّف الحصة غير صالح"),
  reason: z.string().trim().min(1, "يرجى كتابة سبب الإلغاء").max(500),
});

async function resolveSchoolIdFromSlug(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  slug: string
): Promise<string | null> {
  const { data } = await supabase
    .from("schools")
    .select("id")
    .eq("slug", slug)
    .eq("is_active", true)
    .single();
  return data?.id ?? null;
}

async function requireApprovedTeacherForSchool(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  schoolId: string
): Promise<ActionResult<{ teacherId: string; fullName: string; isSuperAdmin: boolean }>> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, full_name, email, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "هذه اللوحة مخصصة لحسابات المعلمين المعتمدين فقط.");
  }

  if (isVerifiedSuperAdmin(profile)) {
    return ok({ teacherId: userId, fullName: profile.full_name, isSuperAdmin: true });
  }

  if (profile.role !== "teacher") {
    return err("FORBIDDEN", "هذه اللوحة مخصصة لحسابات المعلمين المعتمدين فقط.");
  }

  const { data: membership } = await supabase
    .from("teacher_school_memberships")
    .select("status")
    .eq("teacher_id", userId)
    .eq("school_id", schoolId)
    .maybeSingle();

  const isApprovedHere = membership?.status === "approved";

  if (!isApprovedHere) {
    return err(
      "FORBIDDEN",
      "عضويتك في هذه المدرسة لم تُعتمد بعد. يمكنك متابعة الطلبات أو دخول مدارسك المعتمدة من بوابة المعلم."
    );
  }

  return ok({ teacherId: userId, fullName: profile.full_name, isSuperAdmin: false });
}

function computeEndsAtIso(startsAtIso: string, durationMinutes: number): string {
  const start = new Date(startsAtIso);
  return new Date(start.getTime() + durationMinutes * 60_000).toISOString();
}

export interface TeacherConsoleData {
  readonly schoolNameAr: string;
  readonly teacherCode: string;
  readonly teacherFullName: string;
  readonly specialtyAr: string;
  readonly isApproved: boolean;
  readonly subjects: readonly {
    readonly id: string;
    readonly nameAr: string;
    readonly code: string;
  }[];
  readonly halls: readonly {
    readonly id: string;
    readonly nameAr: string;
    readonly code: string;
    readonly maxCapacity: number;
    readonly status: string;
  }[];
  readonly sessions: readonly {
    readonly id: string;
    readonly hallId: string | null;
    readonly subjectId: string;
    readonly teacherId: string;
    readonly teacherCode: string;
    readonly teacherSpecialtyAr: string;
    readonly isOwnSession: boolean;
    readonly titleAr: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly bufferMinutes: number;
    readonly maxCapacity: number | null;
    readonly bookedSeatsCount: number;
    readonly checkedInCount: number;
    readonly status: string;
    readonly deliveryMode: "in_person" | "online";
    readonly meetingUrl: string | null;
    readonly hallCode: string;
    readonly hallNameAr: string;
    readonly subjectCode: string;
    readonly subjectNameAr: string;
  }[];
}

/**
 * Loads active SEC_2_BACC subjects, active halls, and upcoming + recent sessions
 * with NO 14-day schedule cap and multi-school teacher authorization.
 */
export async function getTeacherConsoleData(
  schoolSlug: string
): Promise<ActionResult<TeacherConsoleData>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: school } = await supabase
    .from("schools")
    .select("id, name_ar")
    .eq("slug", schoolSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const teacherResult = await requireApprovedTeacherForSchool(
    supabase,
    user.id,
    school.id
  );
  if (!teacherResult.ok) {
    return teacherResult;
  }

  const [{ data: teacherProfile }, { data: baccGrade }] = await Promise.all([
    supabase
      .from("teacher_profiles")
      .select("teacher_code, specialty_ar")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("academic_grades")
      .select("id")
      .eq("school_id", school.id)
      .eq("code", GRADE_CODES.SEC_2_BACC)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  const [teacherSubjectsRes, allBaccSubjectsRes, hallsRes] = await Promise.all([
    supabase
      .from("teacher_subjects")
      .select(
        "subject_id, subjects!teacher_subjects_subject_id_fkey ( id, name_ar, code, grade_id, is_active )"
      )
      .eq("teacher_id", user.id)
      .eq("school_id", school.id),
    baccGrade
      ? supabase
          .from("subjects")
          .select("id, name_ar, code")
          .eq("school_id", school.id)
          .eq("grade_id", baccGrade.id)
          .eq("is_active", true)
          .order("name_ar", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      .from("halls")
      .select("id, name_ar, code, max_capacity, status")
      .eq("school_id", school.id)
      .eq("status", "active")
      .order("code", { ascending: true }),
  ]);

  const assignedSubjects = (teacherSubjectsRes.data ?? [])
    .map(
      (ts) =>
        ts.subjects as unknown as {
          id: string;
          name_ar: string;
          code: string;
          grade_id: string;
          is_active: boolean;
        } | null
    )
    .filter(
      (s): s is { id: string; name_ar: string; code: string; grade_id: string; is_active: boolean } =>
        Boolean(s && s.is_active && (!baccGrade || s.grade_id === baccGrade.id))
    )
    .map((s) => ({ id: s.id, nameAr: s.name_ar, code: s.code }));

  const fallbackSubjects = (allBaccSubjectsRes.data ?? []).map((s) => ({
    id: s.id,
    nameAr: s.name_ar,
    code: s.code,
  }));

  const subjects =
    assignedSubjects.length > 0 ? assignedSubjects : fallbackSubjects;

  const halls = (hallsRes.data ?? []).map((h) => ({
    id: h.id,
    nameAr: h.name_ar,
    code: h.code,
    maxCapacity: h.max_capacity,
    status: h.status,
  }));

  // Fetch recent past 7 days + all future scheduled sessions (no arbitrary 14-day cap)
  const recentCutoff = new Date(Date.now() - 7 * 86_400_000);
  const { data: sessionsData } = await supabase
    .from("sessions")
    .select(`
      id, hall_id, subject_id, teacher_id, title_ar, starts_at, ends_at, buffer_minutes, max_capacity, booked_seats_count, status,
      delivery_mode,
      halls!sessions_hall_id_fkey ( code, name_ar ),
      subjects!sessions_subject_id_fkey ( code, name_ar ),
      teacher_profiles!sessions_teacher_id_fkey ( teacher_code, specialty_ar )
    `)
    .eq("school_id", school.id)
    .in("status", ["scheduled", "full", "ongoing", "completed"])
    .gte("ends_at", recentCutoff.toISOString())
    .order("starts_at", { ascending: true })
    .limit(250);

  const sessionIds = (sessionsData ?? []).map((s) => s.id);
  const onlineSessionIds = (sessionsData ?? [])
    .filter((s) => s.delivery_mode === "online")
    .map((s) => s.id);
  const checkedInCountBySession = new Map<string, number>();
  const meetingUrlBySessionId = new Map<string, string>();

  const [checkedRowsRes, meetingLinksRes] = await Promise.all([
    sessionIds.length > 0
      ? supabase
          .from("bookings")
          .select("session_id")
          .in("session_id", sessionIds)
          .eq("status", "checked_in")
      : Promise.resolve({ data: [] }),
    onlineSessionIds.length > 0
      ? supabase
          .from("session_meeting_links")
          .select("session_id, meeting_url")
          .in("session_id", onlineSessionIds)
      : Promise.resolve({ data: [] }),
  ]);

  for (const row of checkedRowsRes.data ?? []) {
    checkedInCountBySession.set(
      row.session_id,
      (checkedInCountBySession.get(row.session_id) ?? 0) + 1
    );
  }
  for (const link of meetingLinksRes.data ?? []) {
    meetingUrlBySessionId.set(link.session_id, link.meeting_url);
  }

  const sessions = (sessionsData ?? []).map((s) => {
    const hall = s.halls as unknown as { code: string; name_ar: string } | null;
    const subject = s.subjects as unknown as { code: string; name_ar: string } | null;
    const teacher = s.teacher_profiles as unknown as {
      teacher_code: string;
      specialty_ar: string;
    } | null;
    const deliveryMode = s.delivery_mode ?? "in_person";
    return {
      id: s.id,
      hallId: s.hall_id,
      subjectId: s.subject_id,
      teacherId: s.teacher_id,
      teacherCode: teacher?.teacher_code ?? "",
      teacherSpecialtyAr: teacher?.specialty_ar ?? "معلم المادة",
      isOwnSession: s.teacher_id === user.id,
      titleAr: s.title_ar,
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      bufferMinutes: s.buffer_minutes,
      maxCapacity: s.max_capacity,
      bookedSeatsCount: s.booked_seats_count,
      checkedInCount: checkedInCountBySession.get(s.id) ?? 0,
      status: s.status,
      deliveryMode,
      meetingUrl: meetingUrlBySessionId.get(s.id) ?? null,
      hallCode: deliveryMode === "online" ? "ONLINE" : (hall?.code ?? ""),
      hallNameAr: deliveryMode === "online" ? "بث مباشر أونلاين" : (hall?.name_ar ?? ""),
      subjectCode: subject?.code ?? "",
      subjectNameAr: subject?.name_ar ?? "",
    };
  });

  return ok({
    schoolNameAr: school.name_ar,
    teacherCode: teacherProfile?.teacher_code ?? "T-MEMBER",
    teacherFullName: teacherResult.data.fullName,
    specialtyAr: teacherProfile?.specialty_ar ?? "معلم البكالوريا",
    isApproved: true,
    subjects,
    halls,
    sessions,
  });
}

export interface SessionRosterEntry {
  readonly bookingId: string;
  readonly studentLabel: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly seatNumber: string | null;
  readonly status: string;
  readonly checkedInAt: string | null;
  readonly bookedAt: string;
}

export async function getTeacherSessionRoster(
  schoolSlug: string,
  sessionId: string
): Promise<ActionResult<readonly SessionRosterEntry[]>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const schoolId = await resolveSchoolIdFromSlug(supabase, schoolSlug);
  if (!schoolId) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const teacherResult = await requireApprovedTeacherForSchool(supabase, user.id, schoolId);
  if (!teacherResult.ok) {
    return teacherResult;
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("id, teacher_id")
    .eq("id", sessionId)
    .eq("school_id", schoolId)
    .single();

  if (!session || session.teacher_id !== user.id) {
    return err("FORBIDDEN", "يمكنك فتح كشف الحضور لحصصك فقط.");
  }

  const { data: bookingsData } = await supabase
    .from("bookings")
    .select(`
      id, status, seat_number, checked_in_at, booked_at,
      profiles!bookings_student_id_fkey ( full_name, phone )
    `)
    .eq("session_id", sessionId)
    .eq("school_id", schoolId)
    .in("status", ["confirmed", "waitlisted", "checked_in", "no_show"])
    .order("booked_at", { ascending: true });

  const roster = (bookingsData ?? []).map((b) => {
    const studentProfile = b.profiles as unknown as {
      full_name: string | null;
      phone: string | null;
    } | null;
    const cleanName = studentProfile?.full_name?.trim() || `طالب مسجل (${b.id.slice(0, 6)})`;
    return {
      bookingId: b.id,
      studentLabel: cleanName,
      fullName: cleanName,
      phone: studentProfile?.phone ?? null,
      seatNumber: b.seat_number,
      status: b.status,
      checkedInAt: b.checked_in_at,
      bookedAt: b.booked_at,
    };
  });

  return ok(roster);
}

/**
 * Schedules a single session cleanly on any future date,
 * supporting unlimited (null) capacity for online sessions.
 */
export async function createSessionAction(input: {
  schoolSlug: string;
  hallId?: string | null;
  subjectId: string;
  titleAr: string;
  startsAtIso: string;
  durationMinutes: number;
  maxCapacity?: number | null;
  deliveryMode?: "in_person" | "online";
  meetingUrl?: string | null;
}): Promise<ActionResult<{ sessionId: string }>> {
  const parsed = createSessionSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "البيانات المدخلة غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const rl = await checkRateLimit(`sessions:create:${user.id}`, {
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات جدولة متكررة، يرجى الانتظار قليلاً.");
  }

  if (new Date(parsed.data.startsAtIso).getTime() < Date.now() - 60_000) {
    return err("VALIDATION_ERROR", "لا يمكن جدولة حصة في وقت سابق للوقت الحالي.");
  }

  const supabase = await createSupabaseServerClient();
  const schoolId = await resolveSchoolIdFromSlug(supabase, parsed.data.schoolSlug);
  if (!schoolId) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const teacherResult = await requireApprovedTeacherForSchool(supabase, user.id, schoolId);
  if (!teacherResult.ok) {
    return teacherResult;
  }

  const { data: subjectRow } = await supabase
    .from("subjects")
    .select("id")
    .eq("id", parsed.data.subjectId)
    .eq("school_id", schoolId)
    .eq("is_active", true)
    .maybeSingle();

  if (!subjectRow) {
    return err("VALIDATION_ERROR", "المادة المختارة غير مفعلة في هذه المدرسة.");
  }

  const isOnline = parsed.data.deliveryMode === "online";
  const resolvedHallId = isOnline ? null : (parsed.data.hallId ?? null);

  let maxCapacity: number | null =
    parsed.data.maxCapacity === undefined ? null : parsed.data.maxCapacity;

  if (!isOnline) {
    if (!resolvedHallId) {
      return err("VALIDATION_ERROR", "يرجى اختيار قاعة صالحة.");
    }
    const { data: hall } = await supabase
      .from("halls")
      .select("max_capacity, status")
      .eq("id", resolvedHallId)
      .eq("school_id", schoolId)
      .maybeSingle();

    if (!hall || hall.status !== "active") {
      return err("VALIDATION_ERROR", "القاعة المختارة غير متاحة للحجز حالياً.");
    }
    maxCapacity =
      maxCapacity === null
        ? hall.max_capacity
        : Math.min(maxCapacity, hall.max_capacity);
  }

  const endsAt = computeEndsAtIso(parsed.data.startsAtIso, parsed.data.durationMinutes);

  const { data: school } = await supabase
    .from("schools")
    .select("default_buffer_minutes")
    .eq("id", schoolId)
    .single();
  const bufferMinutes = school?.default_buffer_minutes ?? 15;

  const cleanMeetingUrl =
    isOnline && parsed.data.meetingUrl && parsed.data.meetingUrl.trim().length > 0
      ? parsed.data.meetingUrl.trim()
      : null;

  const { data: sessionRow, error: insertError } = await supabase
    .from("sessions")
    .insert({
      school_id: schoolId,
      hall_id: resolvedHallId,
      teacher_id: user.id,
      subject_id: parsed.data.subjectId,
      title_ar: parsed.data.titleAr,
      starts_at: parsed.data.startsAtIso,
      ends_at: endsAt,
      buffer_minutes: bufferMinutes,
      max_capacity: maxCapacity,
      delivery_mode: parsed.data.deliveryMode,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (insertError) {
    if (insertError.code === "23P01") {
      const requestedStart = new Date(parsed.data.startsAtIso);
      const dayStart = new Date(requestedStart);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart.getTime() + 2 * 86_400_000);

      const [{ data: nearbySessions }, { data: activeHalls }] = await Promise.all([
        supabase
          .from("sessions")
          .select("id, hall_id, teacher_id, starts_at, ends_at, buffer_minutes")
          .eq("school_id", schoolId)
          .neq("status", "cancelled")
          .gte("starts_at", dayStart.toISOString())
          .lte("starts_at", dayEnd.toISOString()),
        supabase
          .from("halls")
          .select("id, name_ar, code")
          .eq("school_id", schoolId)
          .eq("status", "active"),
      ]);

      const hallSessions = resolvedHallId
        ? (nearbySessions ?? []).filter((s) => s.hall_id === resolvedHallId)
        : [];
      const teacherSessions = (nearbySessions ?? []).filter((s) => s.teacher_id === user.id);

      const nextFreeSlotIso = findNextFreeSessionSlot({
        requestedStartMs: requestedStart.getTime(),
        durationMinutes: parsed.data.durationMinutes,
        hallBufferMinutes: bufferMinutes,
        hallSessions: hallSessions.map((s) => ({
          startsAt: s.starts_at,
          endsAt: s.ends_at,
          bufferMinutes: s.buffer_minutes,
        })),
        teacherSessions: teacherSessions.map((s) => ({
          startsAt: s.starts_at,
          endsAt: s.ends_at,
        })),
      });

      const candidateWindow = {
        startsAt: requestedStart,
        endsAt: new Date(endsAt),
        bufferMinutes,
      };
      const alternativeHall = (activeHalls ?? []).find((hall) => {
        if (hall.id === parsed.data.hallId) return false;
        return !(nearbySessions ?? []).some(
          (s) =>
            s.hall_id === hall.id &&
            doBufferedSessionsOverlap(candidateWindow, {
              startsAt: s.starts_at,
              endsAt: s.ends_at,
              bufferMinutes: s.buffer_minutes,
            })
        );
      });

      const suggestions: string[] = [];
      if (nextFreeSlotIso) {
        const timeText = new Intl.DateTimeFormat("ar-EG", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Africa/Cairo",
        }).format(new Date(nextFreeSlotIso));
        suggestions.push(`أقرب موعد متاح بنفس المدرج: ${timeText}`);
      }
      if (alternativeHall) {
        suggestions.push(`أو المدرج البديل المتاح: ${alternativeHall.name_ar} (${alternativeHall.code})`);
      }

      const suffix = suggestions.length > 0 ? ` (${suggestions.join(" · ")})` : "";
      return err(
        "SCHEDULE_CONFLICT",
        `يوجد تعارض في الجدول أو فاصل الانتقال (${bufferMinutes} دقيقة) لهذا المدرج أو المعلم.${suffix}`,
        {
          details: {
            nextFreeSlotIso,
            alternativeHallCode: alternativeHall?.code ?? null,
          },
        }
      );
    }
    return err("INTERNAL_ERROR", insertError.message);
  }

  if (!sessionRow) {
    return err("INTERNAL_ERROR", "تعذر تأكيد إنشاء الحصة.");
  }

  if (cleanMeetingUrl) {
    const { error: linkError } = await supabase
      .from("session_meeting_links")
      .insert({
        session_id: sessionRow.id,
        school_id: schoolId,
        meeting_url: cleanMeetingUrl,
      });

    if (linkError) {
      await supabase.from("sessions").delete().eq("id", sessionRow.id);
      return err("INTERNAL_ERROR", "تعذر حفظ رابط البث المباشر للحصة.");
    }
  }

  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher/book-hall`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/student`);

  return ok({ sessionId: sessionRow.id });
}

export async function createSessionSeriesAction(input: {
  schoolSlug: string;
  hallId?: string | null;
  subjectId: string;
  titleAr: string;
  startsAtIso: string;
  durationMinutes: number;
  recurrenceWeeks: number;
  maxCapacity?: number | null;
  deliveryMode?: "in_person" | "online";
  meetingUrl?: string | null;
}): Promise<ActionResult<{ createdCount: number; conflictDates: string[] }>> {
  const parsed = createSessionSeriesSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "بيانات السلسلة غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const rl = await checkRateLimit(`sessions:create:${user.id}`, {
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات جدولة متكررة، يرجى الانتظار قليلاً.");
  }

  if (new Date(parsed.data.startsAtIso).getTime() < Date.now() - 60_000) {
    return err("VALIDATION_ERROR", "لا يمكن جدولة حصة في وقت سابق للوقت الحالي.");
  }

  const supabase = await createSupabaseServerClient();
  const schoolId = await resolveSchoolIdFromSlug(supabase, parsed.data.schoolSlug);
  if (!schoolId) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const teacherResult = await requireApprovedTeacherForSchool(supabase, user.id, schoolId);
  if (!teacherResult.ok) {
    return teacherResult;
  }

  const { data: subjectRow } = await supabase
    .from("subjects")
    .select("id")
    .eq("id", parsed.data.subjectId)
    .eq("school_id", schoolId)
    .eq("is_active", true)
    .maybeSingle();

  if (!subjectRow) {
    return err("VALIDATION_ERROR", "المادة المختارة غير مفعلة في هذه المدرسة.");
  }

  const isOnline = parsed.data.deliveryMode === "online";
  const resolvedHallId = isOnline ? null : (parsed.data.hallId ?? null);

  let maxCapacity: number | null =
    parsed.data.maxCapacity === undefined ? null : parsed.data.maxCapacity;

  if (!isOnline) {
    if (!resolvedHallId) {
      return err("VALIDATION_ERROR", "يرجى اختيار قاعة صالحة.");
    }
    const { data: hall } = await supabase
      .from("halls")
      .select("max_capacity, status")
      .eq("id", resolvedHallId)
      .eq("school_id", schoolId)
      .maybeSingle();

    if (!hall || hall.status !== "active") {
      return err("VALIDATION_ERROR", "القاعة المختارة غير متاحة للحجز حالياً.");
    }
    maxCapacity =
      maxCapacity === null
        ? hall.max_capacity
        : Math.min(maxCapacity, hall.max_capacity);
  }

  const { data: school } = await supabase
    .from("schools")
    .select("default_buffer_minutes")
    .eq("id", schoolId)
    .single();
  const bufferMinutes = school?.default_buffer_minutes ?? 15;

  const cleanMeetingUrl =
    isOnline && parsed.data.meetingUrl && parsed.data.meetingUrl.trim().length > 0
      ? parsed.data.meetingUrl.trim()
      : null;

  const recurring = computeCairoRecurringSchedule(
    parsed.data.startsAtIso,
    parsed.data.durationMinutes,
    parsed.data.recurrenceWeeks
  );

  const { data: seriesRow, error: seriesError } = await supabase
    .from("session_series")
    .insert({
      school_id: schoolId,
      teacher_id: user.id,
      subject_id: parsed.data.subjectId,
      hall_id: resolvedHallId,
      title_ar: parsed.data.titleAr,
      day_of_week: recurring.dayOfWeek,
      start_time: recurring.startTime,
      duration_minutes: parsed.data.durationMinutes,
      recurrence_weeks: parsed.data.recurrenceWeeks,
      starts_on: recurring.startsOn,
      ends_on: recurring.endsOn,
      delivery_mode: parsed.data.deliveryMode,
    })
    .select("id")
    .single();

  if (seriesError || !seriesRow) {
    return err("INTERNAL_ERROR", seriesError?.message ?? "تعذر إنشاء سلسلة الحصص.");
  }

  let createdCount = 0;
  const conflictDates: string[] = [];

  for (const occurrence of recurring.occurrences) {
    const { data: insertedSession, error: insertError } = await supabase
      .from("sessions")
      .insert({
        school_id: schoolId,
        series_id: seriesRow.id,
        hall_id: resolvedHallId,
        teacher_id: user.id,
        subject_id: parsed.data.subjectId,
        title_ar: parsed.data.titleAr,
        starts_at: occurrence.startsAtIso,
        ends_at: occurrence.endsAtIso,
        buffer_minutes: bufferMinutes,
        max_capacity: maxCapacity,
        delivery_mode: parsed.data.deliveryMode,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !insertedSession) {
      conflictDates.push(occurrence.cairoDate);
      continue;
    }

    if (cleanMeetingUrl) {
      const { error: linkError } = await supabase
        .from("session_meeting_links")
        .insert({
          session_id: insertedSession.id,
          school_id: schoolId,
          meeting_url: cleanMeetingUrl,
        });
      if (linkError) {
        await supabase.from("sessions").delete().eq("id", insertedSession.id);
        conflictDates.push(occurrence.cairoDate);
        continue;
      }
    }

    createdCount++;
  }

  if (createdCount === 0) {
    await supabase.from("session_series").delete().eq("id", seriesRow.id);
  }

  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/student`);

  return ok({ createdCount, conflictDates });
}

export async function cancelSessionAction(input: {
  schoolSlug: string;
  sessionId: string;
  reason: string;
}): Promise<ActionResult<{ cancelled: true }>> {
  const parsed = cancelSessionSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "يرجى كتابة سبب الإلغاء.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const schoolId = await resolveSchoolIdFromSlug(supabase, parsed.data.schoolSlug);
  if (!schoolId) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const teacherResult = await requireApprovedTeacherForSchool(supabase, user.id, schoolId);
  if (!teacherResult.ok) {
    return teacherResult;
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("id, teacher_id, status")
    .eq("id", parsed.data.sessionId)
    .eq("school_id", schoolId)
    .single();

  if (!session) {
    return err("NOT_FOUND", "الحصة غير موجودة.");
  }

  if (session.teacher_id !== user.id && !teacherResult.data.isSuperAdmin) {
    return err("FORBIDDEN", "يمكنك إلغاء حصصك فقط.");
  }

  if (session.status === "cancelled" || session.status === "completed") {
    return err("CONFLICT", "هذه الحصة ملغاة أو منتهية بالفعل.");
  }

  const { error: updateError } = await supabase
    .from("sessions")
    .update({
      status: "cancelled",
      cancellation_reason: parsed.data.reason,
    })
    .eq("id", parsed.data.sessionId);

  if (updateError) {
    return err("INTERNAL_ERROR", updateError.message);
  }

  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/student`);

  return ok({ cancelled: true });
}

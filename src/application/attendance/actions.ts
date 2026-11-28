"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type {
  AttendanceControlState,
  BookingAttendanceFlag,
  BookingStatus,
} from "@/infrastructure/supabase/database.types";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

const sessionQuerySchema = z.object({
  schoolSlug: z.string().min(1),
  sessionId: z.string().uuid("معرّف الحصة غير صالح"),
});

const attendanceStateSchema = z.object({
  schoolSlug: z.string().min(1),
  sessionId: z.string().uuid("معرّف الحصة غير صالح"),
  bookingId: z.string().uuid("معرّف سجل الطالب غير صالح"),
  state: z.enum(["present", "late", "absent", "reset"]),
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

async function requireTeacherOrAdmin(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  schoolId: string
): Promise<ActionResult<{ role: string }>> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "الملف الشخصي غير مفعل.");
  }

  if (isVerifiedSuperAdmin(profile)) {
    return ok({ role: "super_admin" });
  }

  if (profile.role === "school_admin" && profile.school_id === schoolId) {
    return ok({ role: profile.role });
  }

  if (profile.role === "teacher") {
    const { data: membership } = await supabase
      .from("teacher_school_memberships")
      .select("status")
      .eq("teacher_id", userId)
      .eq("school_id", schoolId)
      .maybeSingle();

    if (membership?.status === "approved" || profile.school_id === schoolId) {
      return ok({ role: profile.role });
    }
  }

  return err("FORBIDDEN", "صلاحية تحضير الطلاب متاحة للمعلم المعتمد أو إدارة المدرسة فقط.");
}

export interface AttendanceStudentEntry {
  readonly bookingId: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly seatNumber: string | null;
  readonly waitlistPosition: number | null;
  readonly status: BookingStatus;
  readonly attendanceFlag: BookingAttendanceFlag;
  readonly lateMinutes: number;
  readonly checkedInAt: string | null;
  readonly bookedAt: string;
}

export interface SessionAttendanceData {
  readonly session: {
    readonly id: string;
    readonly titleAr: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly maxCapacity: number | null;
    readonly bookedSeatsCount: number;
    readonly status: string;
    readonly deliveryMode: "in_person" | "online";
    readonly hallNameAr: string;
    readonly subjectNameAr: string;
    readonly teacherSpecialtyAr: string;
  };
  readonly students: readonly AttendanceStudentEntry[];
}

/**
 * Loads registered students for a session so teachers can search by full name
 * and toggle attendance cleanly (present, late, absent, or reset) without deductions.
 */
export async function getSessionAttendanceData(
  schoolSlug: string,
  sessionId: string
): Promise<ActionResult<SessionAttendanceData>> {
  const parsed = sessionQuerySchema.safeParse({ schoolSlug, sessionId });
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "بيانات الحصة غير صحيحة.");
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

  const access = await requireTeacherOrAdmin(supabase, user.id, schoolId);
  if (!access.ok) {
    return access;
  }

  const { data: sessionRow } = await supabase
    .from("sessions")
    .select(`
      id, teacher_id, title_ar, starts_at, ends_at, max_capacity, booked_seats_count, status, delivery_mode,
      halls!sessions_hall_id_fkey ( name_ar ),
      subjects!sessions_subject_id_fkey ( name_ar ),
      teacher_profiles!sessions_teacher_id_fkey ( specialty_ar )
    `)
    .eq("id", parsed.data.sessionId)
    .eq("school_id", schoolId)
    .single();

  if (!sessionRow) {
    return err("NOT_FOUND", "الحصة غير موجودة.");
  }

  if (access.data.role === "teacher" && sessionRow.teacher_id !== user.id) {
    return err("FORBIDDEN", "يمكنك فتح كشف التحضير لحصصك فقط.");
  }

  const { data: bookingsData, error: bookingsError } = await supabase
    .from("bookings")
    .select(`
      id, student_id, status, attendance_flag, late_minutes, seat_number, waitlist_position, checked_in_at, booked_at,
      profiles!bookings_student_id_fkey ( full_name, phone )
    `)
    .eq("session_id", parsed.data.sessionId)
    .eq("school_id", schoolId)
    .in("status", ["confirmed", "checked_in", "waitlisted", "no_show"])
    .limit(500);

  if (bookingsError) {
    return err("INTERNAL_ERROR", bookingsError.message);
  }

  const hall = sessionRow.halls as unknown as { name_ar: string } | null;
  const subject = sessionRow.subjects as unknown as { name_ar: string } | null;
  const teacher = sessionRow.teacher_profiles as unknown as { specialty_ar: string } | null;

  const students: AttendanceStudentEntry[] = (bookingsData ?? [])
    .map((b) => {
      const profile = b.profiles as unknown as {
        full_name: string | null;
        phone: string | null;
      } | null;

      return {
        bookingId: b.id,
        studentId: b.student_id,
        fullName: profile?.full_name?.trim() || `طالب (${b.id.slice(0, 6)})`,
        phone: profile?.phone ?? null,
        seatNumber: b.seat_number,
        waitlistPosition: b.waitlist_position,
        status: b.status,
        attendanceFlag: (b.attendance_flag ?? "on_time") as BookingAttendanceFlag,
        lateMinutes: b.late_minutes ?? 0,
        checkedInAt: b.checked_in_at,
        bookedAt: b.booked_at,
      };
    })
    .sort((a, b) => {
      const aWait = a.status === "waitlisted" ? 1 : 0;
      const bWait = b.status === "waitlisted" ? 1 : 0;
      if (aWait !== bWait) return aWait - bWait;
      return a.fullName.localeCompare(b.fullName, "ar");
    });

  return ok({
    session: {
      id: sessionRow.id,
      titleAr: sessionRow.title_ar,
      startsAt: sessionRow.starts_at,
      endsAt: sessionRow.ends_at,
      maxCapacity: sessionRow.max_capacity,
      bookedSeatsCount: sessionRow.booked_seats_count,
      status: sessionRow.status,
      deliveryMode: sessionRow.delivery_mode,
      hallNameAr:
        sessionRow.delivery_mode === "online"
          ? "بث مباشر (أونلاين)"
          : hall?.name_ar ?? "القاعة المدرسية",
      subjectNameAr: subject?.name_ar ?? "مادة دراسية",
      teacherSpecialtyAr: teacher?.specialty_ar ?? "معلم المادة",
    },
    students,
  });
}

/**
 * Transitions a student's attendance state freely between
 * present, late, absent, or reset with zero financial deductions.
 */
export async function setStudentAttendanceStateAction(input: {
  schoolSlug: string;
  sessionId: string;
  bookingId: string;
  state: AttendanceControlState;
}): Promise<ActionResult<{ state: AttendanceControlState }>> {
  const parsed = attendanceStateSchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "بيانات حالة الحضور غير صالحة.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: rpcRes, error } = await supabase.rpc(
    "set_student_attendance_status",
    {
      p_booking_id: parsed.data.bookingId,
      p_state: parsed.data.state,
      p_late_minutes: parsed.data.state === "late" ? 10 : 0,
    }
  );

  if (error || !rpcRes) {
    return err("FORBIDDEN", error?.message ?? "تعذر تحديث حالة حضور الطالب.");
  }

  if (!rpcRes.ok) {
    return err("FORBIDDEN", rpcRes.message_ar);
  }

  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher/sessions/${parsed.data.sessionId}`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/teacher`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/student`);
  revalidatePath(`/s/${parsed.data.schoolSlug}/student/schedule`);

  return ok({ state: parsed.data.state });
}

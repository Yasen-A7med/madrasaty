import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canAdministerSchool } from "@/application/auth/guards";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/infrastructure/supabase/server";
import {
  formatCairoDate,
  formatCairoTime,
  getBookingStatusLabel,
} from "@/lib/formatters";

const uuidSchema = z.string().uuid();

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const sanitized = /^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

/**
 * Exports clean student session attendance CSV records for school coordinators.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const schoolSlug = searchParams.get("schoolSlug");
  const rawSessionId = searchParams.get("sessionId");
  let sessionId: string | null = null;

  if (!schoolSlug || schoolSlug.length > 80) {
    return NextResponse.json(
      { error: "MISSING_SCHOOL_SLUG" },
      { status: 400 }
    );
  }

  if (rawSessionId !== null && rawSessionId.trim() !== "") {
    const parsedSession = uuidSchema.safeParse(rawSessionId.trim());
    if (!parsedSession.success) {
      return NextResponse.json({ error: "INVALID_SESSION_ID" }, { status: 400 });
    }
    sessionId = parsedSession.data;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { data: school } = await supabase
    .from("schools")
    .select("id, slug, name_ar")
    .eq("slug", schoolSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!school) {
    return NextResponse.json({ error: "SCHOOL_NOT_FOUND" }, { status: 404 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  const isSchoolAdmin = canAdministerSchool(
    profile ? { ...profile, email: profile.email ?? user.email } : null,
    school.id
  );

  if (!isSchoolAdmin) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const rl = await checkRateLimit(`export:${user.id}:${school.id}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  let sessionsQuery = supabase
    .from("sessions")
    .select(
      `
      id, title_ar, delivery_mode, starts_at, ends_at,
      max_capacity, booked_seats_count,
      subjects!sessions_subject_id_fkey ( name_ar ),
      halls!sessions_hall_id_fkey ( code ),
      teacher_profiles!sessions_teacher_id_fkey ( teacher_code, profiles!teacher_profiles_id_fkey ( full_name ) )
    `
    )
    .eq("school_id", school.id)
    .order("starts_at", { ascending: false })
    .limit(100);

  if (sessionId) {
    sessionsQuery = sessionsQuery.eq("id", sessionId);
  }

  const { data: sessions } = await sessionsQuery;
  const sessionIds = (sessions ?? []).map((s) => s.id);

  let bookings: Array<{
    session_id: string;
    seat_number: string | null;
    status: string;
    attendance_flag: string;
    checked_in_at: string | null;
    profiles: { full_name: string; phone: string | null } | null;
  }> = [];

  if (sessionIds.length > 0) {
    const { data: bookingRows } = await supabase
      .from("bookings")
      .select(
        `
        session_id, seat_number, status, attendance_flag, checked_in_at,
        profiles!bookings_student_id_fkey ( full_name, phone )
      `
      )
      .in("session_id", sessionIds)
      .order("booked_at", { ascending: true })
      .limit(5000);

    bookings = (bookingRows ?? []) as unknown as typeof bookings;
  }

  const headers = [
    "المدرسة",
    "عنوان الحصة",
    "المادة",
    "نوع الحضور",
    "القاعة",
    "المعلم",
    "التاريخ",
    "الساعة",
    "اسم الطالب",
    "رقم الهاتف",
    "رقم الحجز",
    "حالة الحضور",
    "وقت التسجيل",
  ];

  const rows: string[][] = [];
  const bookingsBySession = new Map<string, typeof bookings>();
  for (const b of bookings) {
    const list = bookingsBySession.get(b.session_id) ?? [];
    list.push(b);
    bookingsBySession.set(b.session_id, list);
  }

  for (const sess of sessions ?? []) {
    const subj = sess.subjects as unknown as { name_ar: string } | null;
    const hall = sess.halls as unknown as { code: string } | null;
    const tp = sess.teacher_profiles as unknown as {
      teacher_code: string;
      profiles: { full_name: string } | null;
    } | null;

    const list = bookingsBySession.get(sess.id) ?? [];
    if (list.length === 0) {
      rows.push([
        school.name_ar,
        sess.title_ar,
        subj?.name_ar ?? "",
        sess.delivery_mode === "online" ? "أونلاين" : "حضوري",
        hall?.code ?? "بث مباشر",
        tp?.profiles?.full_name ?? tp?.teacher_code ?? "",
        formatCairoDate(sess.starts_at),
        formatCairoTime(sess.starts_at),
        "—",
        "—",
        "—",
        "لا يوجد مسجلون",
        "—",
      ]);
      continue;
    }

    for (const b of list) {
      const flagLabel =
        b.status === "checked_in" && b.attendance_flag === "late"
          ? "متأخر"
          : getBookingStatusLabel(b.status as Parameters<typeof getBookingStatusLabel>[0]);
      rows.push([
        school.name_ar,
        sess.title_ar,
        subj?.name_ar ?? "",
        sess.delivery_mode === "online" ? "أونلاين" : "حضوري",
        hall?.code ?? "بث مباشر",
        tp?.profiles?.full_name ?? tp?.teacher_code ?? "",
        formatCairoDate(sess.starts_at),
        formatCairoTime(sess.starts_at),
        b.profiles?.full_name ?? "طالب",
        b.profiles?.phone ?? "—",
        b.seat_number ?? "انتظار",
        flagLabel,
        b.checked_in_at ? formatCairoTime(b.checked_in_at) : "—",
      ]);
    }
  }

  const csvContent =
    "\uFEFF" +
    [headers, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(","))
      .join("\r\n");

  const filename = sessionId
    ? `modarrag-roster-${school.slug}.csv`
    : `modarrag-report-${school.slug}.csv`;

  const adminClient = createSupabaseAdminClient();
  if (adminClient) {
    await adminClient
      .from("audit_logs")
      .insert({
        school_id: school.id,
        actor_id: user.id,
        action: "attendance_csv_exported",
        entity_type: "school",
        entity_id: school.id,
        details: { session_id: sessionId, row_count: rows.length },
      })
      .then(() => undefined, () => undefined);
  }

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Printer,
  RotateCcw,
  Search,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import {
  setStudentAttendanceStateAction,
  type AttendanceStudentEntry,
  type SessionAttendanceData,
} from "@/application/attendance/actions";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import type { AttendanceControlState } from "@/infrastructure/supabase/database.types";
import {
  formatArabicNumber,
  formatCairoDate,
  formatCairoTime,
  formatCairoTimeRange,
} from "@/lib/formatters";
import { matchesArabicQuery } from "@/lib/arabic-search";
import { cn } from "@/lib/utils";

export interface SessionRosterClientProps {
  readonly schoolSlug: string;
  readonly initialData: SessionAttendanceData;
}

/**
 * Attendance Roster Client (Requirements 7 & 8):
 * - Zero monetary penalties/deductions.
 * - Direct buttons per student: حاضر (present), متأخر (late), غائب (absent), and إعادة تعيين (reset).
 * - Immediate optimistic state update + real DB persistence.
 */
export function SessionRosterClient({
  schoolSlug,
  initialData,
}: SessionRosterClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [students, setStudents] = React.useState<readonly AttendanceStudentEntry[]>(
    initialData.students
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "unmarked" | "present" | "absent"
  >("all");
  const [busyBookingId, setBusyBookingId] = React.useState<string | null>(null);
  const [batchMarking, setBatchMarking] = React.useState(false);

  const [prevInitialStudents, setPrevInitialStudents] = React.useState(
    initialData.students
  );
  if (initialData.students !== prevInitialStudents) {
    setPrevInitialStudents(initialData.students);
    setStudents(initialData.students);
  }

  const { session } = initialData;

  const admittedStudents = React.useMemo(
    () => students.filter((s) => s.status !== "waitlisted"),
    [students]
  );

  const waitlistedStudents = React.useMemo(
    () => students.filter((s) => s.status === "waitlisted"),
    [students]
  );

  const presentOnTimeCount = React.useMemo(
    () =>
      admittedStudents.filter(
        (s) => s.status === "checked_in" && s.attendanceFlag !== "late"
      ).length,
    [admittedStudents]
  );

  const lateCount = React.useMemo(
    () =>
      admittedStudents.filter(
        (s) => s.status === "checked_in" && s.attendanceFlag === "late"
      ).length,
    [admittedStudents]
  );

  const absentCount = React.useMemo(
    () => admittedStudents.filter((s) => s.status === "no_show").length,
    [admittedStudents]
  );

  const filteredAdmitted = React.useMemo(() => {
    return admittedStudents.filter((s) => {
      if (statusFilter === "unmarked" && (s.status === "checked_in" || s.status === "no_show")) {
        return false;
      }
      if (statusFilter === "present" && s.status !== "checked_in") {
        return false;
      }
      if (statusFilter === "absent" && s.status !== "no_show") {
        return false;
      }
      if (!searchQuery.trim()) return true;
      return (
        matchesArabicQuery(s.fullName, searchQuery) ||
        matchesArabicQuery(s.seatNumber, searchQuery) ||
        matchesArabicQuery(s.phone, searchQuery)
      );
    });
  }, [admittedStudents, searchQuery, statusFilter]);

  const unmarkedStudents = React.useMemo(
    () =>
      admittedStudents.filter(
        (s) => s.status !== "checked_in" && s.status !== "no_show"
      ),
    [admittedStudents]
  );

  const handleMarkUnmarkedPresent = async () => {
    if (unmarkedStudents.length === 0) return;
    setBatchMarking(true);
    let succeeded = 0;
    try {
      const results = await Promise.all(
        unmarkedStudents.map((entry) =>
          setStudentAttendanceStateAction({
            schoolSlug,
            sessionId: session.id,
            bookingId: entry.bookingId,
            state: "present",
          })
        )
      );
      const nowIso = new Date().toISOString();
      const succeededIds = new Set<string>();
      results.forEach((res, idx) => {
        if (res.ok && unmarkedStudents[idx]) {
          succeeded += 1;
          succeededIds.add(unmarkedStudents[idx].bookingId);
        }
      });

      if (succeededIds.size > 0) {
        setStudents((curr) =>
          curr.map((s) =>
            succeededIds.has(s.bookingId)
              ? {
                  ...s,
                  status: "checked_in",
                  attendanceFlag: "on_time",
                  lateMinutes: 0,
                  checkedInAt: s.checkedInAt ?? nowIso,
                }
              : s
          )
        );
        toast({
          title: `تم تسجيل حضور ${formatArabicNumber(succeeded)} طالب دفعة واحدة ✓`,
          variant: "success",
        });
        router.refresh();
      } else {
        toast({
          title: "تعذر تنفيذ التحضير الجماعي",
          variant: "error",
        });
      }
    } finally {
      setBatchMarking(false);
    }
  };

  const handleStateChange = async (
    entry: AttendanceStudentEntry,
    nextState: AttendanceControlState
  ) => {
    setBusyBookingId(entry.bookingId);

    const prevStudents = students;
    setStudents((curr) =>
      curr.map((s) => {
        if (s.bookingId !== entry.bookingId) return s;
        if (nextState === "present") {
          return {
            ...s,
            status: "checked_in",
            attendanceFlag: "on_time",
            lateMinutes: 0,
            checkedInAt: s.checkedInAt ?? new Date().toISOString(),
          };
        }
        if (nextState === "late") {
          return {
            ...s,
            status: "checked_in",
            attendanceFlag: "late",
            lateMinutes: 10,
            checkedInAt: s.checkedInAt ?? new Date().toISOString(),
          };
        }
        if (nextState === "absent") {
          return {
            ...s,
            status: "no_show",
            attendanceFlag: "absent",
            lateMinutes: 0,
            checkedInAt: null,
          };
        }
        return {
          ...s,
          status: "confirmed",
          attendanceFlag: "on_time",
          lateMinutes: 0,
          checkedInAt: null,
        };
      })
    );

    try {
      const res = await setStudentAttendanceStateAction({
        schoolSlug,
        sessionId: session.id,
        bookingId: entry.bookingId,
        state: nextState,
      });

      if (!res.ok) {
        setStudents(prevStudents);
        toast({
          title: "تعذر تحديث حالة الطالب",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      const label =
        nextState === "present"
          ? `تم تسجيل حضور ${entry.fullName}`
          : nextState === "late"
            ? `تم تسجيل تأخر ${entry.fullName}`
            : nextState === "absent"
              ? `تم تسجيل غياب ${entry.fullName}`
              : `تمت إعادة تعيين حالة ${entry.fullName}`;

      toast({ title: label, variant: nextState === "reset" ? "info" : "success" });
      router.refresh();
    } finally {
      setBusyBookingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <MotionReveal className="flex flex-col gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between print:border-slate-300">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/s/${schoolSlug}/teacher`}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline dark:text-cyan-300 print:hidden"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>العودة للحصص</span>
            </Link>
            <Badge variant="info" size="sm">
              {session.deliveryMode === "online" ? "أونلاين" : session.hallNameAr}
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
            كشف تحضير الطلاب — {session.titleAr}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {session.subjectNameAr} · {formatCairoDate(session.startsAt)} ·{" "}
            {formatCairoTimeRange(session.startsAt, session.endsAt)}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => window.print()}
          leftIcon={<Printer className="h-4 w-4" />}
          className="print:hidden"
        >
          طباعة الكشف
        </Button>
      </MotionReveal>

      {/* Summary Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card className="p-3.5 text-center">
          <p className="text-[11px] font-bold text-[var(--text-muted)]">إجمالي المسجلين</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatArabicNumber(admittedStudents.length)}
          </p>
        </Card>
        <Card className="p-3.5 text-center">
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">حاضر</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatArabicNumber(presentOnTimeCount)}
          </p>
        </Card>
        <Card className="p-3.5 text-center">
          <p className="text-[11px] font-bold text-amber-600 dark:text-amber-300">متأخر</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-600 dark:text-amber-300">
            {formatArabicNumber(lateCount)}
          </p>
        </Card>
        <Card className="p-3.5 text-center">
          <p className="text-[11px] font-bold text-red-600 dark:text-red-300">غائب</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-red-600 dark:text-red-300">
            {formatArabicNumber(absentCount)}
          </p>
        </Card>
        <Card className="col-span-2 p-3.5 text-center sm:col-span-1">
          <p className="text-[11px] font-bold text-[var(--text-muted)]">قائمة انتظار</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text-secondary)]">
            {formatArabicNumber(waitlistedStudents.length)}
          </p>
        </Card>
      </div>

      {/* Search Bar + Filter Tabs + 1-Click Batch Present */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="w-full max-w-md">
          <Input
            placeholder="ابحث باسم الطالب أو رقم المقعد أو الهاتف..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            startIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `الكل (${formatArabicNumber(admittedStudents.length)})` },
              { id: "unmarked", label: `غير مسجل (${formatArabicNumber(unmarkedStudents.length)})` },
              { id: "present", label: `حاضر (${formatArabicNumber(presentOnTimeCount + lateCount)})` },
              { id: "absent", label: `غائب (${formatArabicNumber(absentCount)})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                "min-h-[42px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                statusFilter === tab.id
                  ? "border-[#2563EB] bg-[#2563EB] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {tab.label}
            </button>
          ))}

          {unmarkedStudents.length > 0 && (
            <Button
              type="button"
              variant="emerald"
              size="md"
              loading={batchMarking}
              onClick={handleMarkUnmarkedPresent}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              تحضير الكل كحاضر ({formatArabicNumber(unmarkedStudents.length)})
            </Button>
          )}
        </div>
      </div>

      {/* Admitted Students Checklist */}
      {filteredAdmitted.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Users className="h-8 w-8 text-[var(--text-muted)]" />
          <p className="text-sm font-bold text-[var(--text-secondary)]">
            لا يوجد طلاب مطابقون للبحث في هذه الحصة حالياً.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredAdmitted.map((entry) => {
            const isBusy = busyBookingId === entry.bookingId;
            const isPresent =
              entry.status === "checked_in" && entry.attendanceFlag !== "late";
            const isLate =
              entry.status === "checked_in" && entry.attendanceFlag === "late";
            const isAbsent = entry.status === "no_show";
            const isMarked = isPresent || isLate || isAbsent;

            return (
              <Card
                key={entry.bookingId}
                className={cn(
                  "flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                  isPresent && "border-emerald-300/70 bg-emerald-50/40 dark:border-emerald-500/35 dark:bg-emerald-500/8",
                  isLate && "border-amber-300/70 bg-amber-50/40 dark:border-amber-500/35 dark:bg-amber-500/8",
                  isAbsent && "border-red-300/70 bg-red-50/30 dark:border-red-500/35 dark:bg-red-500/8"
                )}
              >
                <div className="flex items-start gap-3">
                  <Badge variant="mono" size="md" className="mt-0.5 shrink-0">
                    {entry.seatNumber ?? "مقعد"}
                  </Badge>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-extrabold text-[#0A1F44] dark:text-white">
                        {entry.fullName}
                      </p>
                      {isPresent && (
                        <Badge variant="success" size="sm">
                          حاضر ✓
                        </Badge>
                      )}
                      {isLate && (
                        <Badge variant="warning" size="sm">
                          متأخر
                        </Badge>
                      )}
                      {isAbsent && (
                        <Badge variant="danger" size="sm">
                          غائب
                        </Badge>
                      )}
                      {!isMarked && (
                        <Badge variant="neutral" size="sm">
                          غير مسجل بعد
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                      {entry.phone ? `${entry.phone} · ` : ""}
                      {entry.checkedInAt
                        ? `سُجل الساعة ${formatCairoTime(entry.checkedInAt)}`
                        : `حجز الساعة ${formatCairoTime(entry.bookedAt)}`}
                    </p>
                  </div>
                </div>

                {/* Action buttons: حاضر / متأخر / غائب + compact إعادة تعيين */}
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <Button
                    type="button"
                    size="sm"
                    variant={isPresent ? "emerald" : "outline"}
                    disabled={isBusy}
                    onClick={() => handleStateChange(entry, "present")}
                    leftIcon={<UserCheck className="h-4 w-4" />}
                  >
                    حاضر
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={isLate ? "primary" : "outline"}
                    disabled={isBusy}
                    onClick={() => handleStateChange(entry, "late")}
                    leftIcon={<Clock className="h-4 w-4" />}
                  >
                    متأخر
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={isAbsent ? "danger" : "outline"}
                    disabled={isBusy}
                    onClick={() => handleStateChange(entry, "absent")}
                    leftIcon={<UserX className="h-4 w-4" />}
                  >
                    غائب
                  </Button>

                  <button
                    type="button"
                    disabled={isBusy || !isMarked}
                    onClick={() => handleStateChange(entry, "reset")}
                    title="إعادة تعيين حالة الطالب إلى غير مسجل"
                    className={cn(
                      "inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-colors",
                      isMarked
                        ? "cursor-pointer border-[var(--border-strong)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#2563EB] hover:text-[var(--text-primary)]"
                        : "cursor-not-allowed border-transparent text-[var(--text-muted)] opacity-45"
                    )}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>إعادة تعيين</span>
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Waitlisted section */}
      {waitlistedStudents.length > 0 && (
        <section className="flex flex-col gap-2 pt-2">
          <h2 className="text-sm font-bold text-[var(--text-muted)]">
            قائمة الانتظار ({formatArabicNumber(waitlistedStudents.length)})
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {waitlistedStudents.map((w) => (
              <Card key={w.bookingId} className="flex items-center justify-between p-3.5 opacity-80">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">{w.fullName}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    الترتيب #{formatArabicNumber(w.waitlistPosition ?? 1)}
                  </p>
                </div>
                <Badge variant="neutral" size="sm">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  انتظار
                </Badge>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

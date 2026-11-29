"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  CalendarDays,
  CalendarPlus,
  ClipboardCheck,
  Laptop,
  MapPin,
  ShieldAlert,
  Users,
  Video,
  XCircle,
} from "lucide-react";
import {
  cancelSessionAction,
  type TeacherConsoleData,
} from "@/application/sessions/actions";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import {
  formatArabicNumber,
  formatCairoDate,
  formatCairoTimeRange,
  getSessionStatusLabel,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

export function TeacherSubNav({ schoolSlug }: { readonly schoolSlug: string }) {
  const pathname = usePathname();
  const base = `/s/${schoolSlug}/teacher`;

  const tabs = [
    { href: "/teacher", label: "كل مدارسي", icon: ArrowRightLeft, active: false },
    { href: base, label: "الحصص", icon: CalendarDays, active: pathname === base },
    {
      href: `${base}/book-hall`,
      label: "حجز حصة جديدة",
      icon: CalendarPlus,
      active: pathname.startsWith(`${base}/book-hall`),
    },
    {
      href: `${base}/lectures`,
      label: "المحاضرات المسجلة",
      icon: Video,
      active: pathname.startsWith(`${base}/lectures`),
    },
  ] as const;

  return (
    <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
      {tabs.map((t) => {
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap",
              t.active
                ? "border-[#2563EB] bg-[#2563EB] text-white"
                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

export function TeacherAccessNotice({
  schoolSlug,
  errorCode,
  errorMessage,
}: {
  readonly schoolSlug: string;
  readonly errorCode: string;
  readonly errorMessage: string;
}) {
  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          <CardTitle className="text-xl">
            {errorCode === "UNAUTHORIZED"
              ? "مطلوب تسجيل الدخول"
              : "صلاحية المعلم مطلوبة"}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-base text-[var(--text-secondary)]">{errorMessage}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher/login"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            دخول بوابة المعلم
          </Link>
          <Link
            href="/teacher"
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            كل مدارسي
          </Link>
          <Link
            href={`/s/${schoolSlug}`}
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            بوابة المدرسة
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export interface TeacherDashboardClientProps {
  readonly schoolSlug: string;
  readonly data: TeacherConsoleData;
}

/**
 * Clean School-Scoped Teacher Console: manage sessions, check attendance rosters,
 * schedule unlimited online or classroom sessions, and switch effortlessly between approved schools.
 */
export function TeacherDashboardClient({
  schoolSlug,
  data,
}: TeacherDashboardClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [cancelTarget, setCancelTarget] = React.useState<{
    id: string;
    titleAr: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);

  const ownSessions = React.useMemo(
    () => data.sessions.filter((s) => s.isOwnSession),
    [data.sessions]
  );

  const totalBooked = ownSessions.reduce((sum, s) => sum + s.bookedSeatsCount, 0);
  const totalCheckedIn = ownSessions.reduce((sum, s) => sum + s.checkedInCount, 0);

  const handleCancelSession = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await cancelSessionAction({
        schoolSlug,
        sessionId: cancelTarget.id,
        reason: cancelReason,
      });

      if (!res.ok) {
        toast({
          title: "تعذر إلغاء الحصة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      toast({
        title: "تم إلغاء الحصة بنجاح",
        variant: "success",
      });
      setCancelTarget(null);
      setCancelReason("");
      router.refresh();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Banner */}
      <MotionReveal className="flex flex-col gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" size="sm" dot>
              معتمد في المدرسة
            </Badge>
            <Badge variant="mono" size="sm">
              {data.teacherCode}
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
            لوحة المعلم — {data.schoolNameAr}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            أ/ {data.teacherFullName} · {data.specialtyAr} · الصف الثاني الثانوي بكالوريا
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher"
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>تبديل المدرسة</span>
          </Link>
          <Link
            href={`/s/${schoolSlug}/teacher/book-hall`}
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <CalendarPlus className="h-4 w-4" />
            <span>جدولة حصة جديدة</span>
          </Link>
        </div>
      </MotionReveal>

      {/* Fast 1-Click Teacher Launchpad */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href={`/s/${schoolSlug}/teacher/book-hall`}
          className="hover-lift-card flex items-center gap-3.5 rounded-2xl border border-[#2563EB]/25 bg-[#EEF5FF]/70 p-4 text-[#0A1F44] transition-colors hover:border-[#2563EB] dark:border-blue-400/30 dark:bg-blue-500/12 dark:text-white"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
            <CalendarPlus className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold">+ حجز قاعة / حصة</p>
            <p className="text-xs text-[var(--text-secondary)]">موعد حضوري أو أونلاين</p>
          </div>
        </Link>

        <Link
          href={`/s/${schoolSlug}/teacher/lectures`}
          className="hover-lift-card flex items-center gap-3.5 rounded-2xl border border-emerald-500/25 bg-emerald-50/70 p-4 text-[#0A1F44] transition-colors hover:border-emerald-500 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-white"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Video className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold">+ نشر محاضرة مسجلة</p>
            <p className="text-xs text-[var(--text-secondary)]">إضافة رابط يوتيوب أو درايف</p>
          </div>
        </Link>

        <Link
          href="/teacher"
          className="hover-lift-card flex items-center gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-[#0A1F44] transition-colors hover:border-[var(--border-strong)] dark:text-white"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0A1F44] text-cyan-300 dark:bg-white/10">
            <ArrowRightLeft className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold">المدارس المعتمدة</p>
            <p className="text-xs text-[var(--text-secondary)]">تبديل أو التقديم لمدرسة</p>
          </div>
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-bold text-[var(--text-muted)]">حصصي بالمدرسة</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0A1F44] dark:text-white">
            {formatArabicNumber(ownSessions.length)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-bold text-[var(--text-muted)]">الطلاب المسجلون</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#2563EB] dark:text-cyan-300">
            {formatArabicNumber(totalBooked)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-bold text-[var(--text-muted)]">إجمالي الحضور المسجل</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatArabicNumber(totalCheckedIn)}
          </p>
        </Card>
      </div>

      {/* Upcoming & Recent Sessions */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            حصصي المجدولة وقوائم الحضور ({formatArabicNumber(ownSessions.length)})
          </h2>
          <Link
            href={`/s/${schoolSlug}/teacher/lectures`}
            className="text-xs font-bold text-[#2563EB] hover:underline dark:text-cyan-300"
          >
            المحاضرات المسجلة (روابط) ←
          </Link>
        </div>

        {ownSessions.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="text-base font-bold text-[var(--text-primary)]">
              لا توجد حصص مجدولة
            </p>
            <Link
              href={`/s/${schoolSlug}/teacher/book-hall`}
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <CalendarPlus className="h-4 w-4" />
              <span>جدولة حصة</span>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {ownSessions.map((sess) => {
              const isOnline = sess.deliveryMode === "online";
              return (
                <Card key={sess.id} className="flex flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        variant={isOnline ? "info" : "neutral"}
                        size="sm"
                      >
                        {isOnline ? (
                          <Laptop className="h-3.5 w-3.5" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5" />
                        )}
                        <span>{isOnline ? "بث مباشر أونلاين" : sess.hallNameAr}</span>
                      </Badge>
                      <Badge
                        variant={sess.status === "full" ? "warning" : "success"}
                        size="sm"
                      >
                        {getSessionStatusLabel(sess.status as Parameters<typeof getSessionStatusLabel>[0])}
                      </Badge>
                    </div>

                    <h3 className="mt-2.5 text-base font-extrabold text-[#0A1F44] dark:text-white">
                      {sess.titleAr}
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-[#2563EB] dark:text-cyan-300">
                      {sess.subjectNameAr}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
                      <span>{formatCairoDate(sess.startsAt)}</span>
                      <span>· {formatCairoTimeRange(sess.startsAt, sess.endsAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] tabular-nums">
                      <Users className="h-4 w-4 text-[#2563EB]" />
                      {sess.maxCapacity === null
                        ? `${formatArabicNumber(sess.bookedSeatsCount)} طالب · سعة مفتوحة`
                        : `${formatArabicNumber(sess.bookedSeatsCount)} / ${formatArabicNumber(sess.maxCapacity)} مقعد`}
                    </span>

                    <div className="flex items-center gap-2">
                      {sess.status !== "completed" && sess.status !== "cancelled" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setCancelTarget({ id: sess.id, titleAr: sess.titleAr })
                          }
                          leftIcon={<XCircle className="h-3.5 w-3.5 text-red-600" />}
                        >
                          إلغاء
                        </Button>
                      )}
                      <Link
                        href={`/s/${schoolSlug}/teacher/sessions/${sess.id}`}
                        className={buttonVariants({ variant: "emerald", size: "sm" })}
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        <span>تحضير الطلاب بالاسم</span>
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Cancel Session Confirmation Dialog */}
      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent>
          {cancelTarget && (
            <form onSubmit={handleCancelSession}>
              <DialogHeader>
                <DialogTitle>إلغاء الحصة المجدولة</DialogTitle>
                <DialogDescription>{cancelTarget.titleAr}</DialogDescription>
              </DialogHeader>
              <div className="mt-4">
                <Input
                  label="سبب الإلغاء (يصل للطلاب)"
                  required
                  placeholder="مثال: تعارض طارئ في الموعد وسيتم إعادة الجدولة"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
              <DialogFooter className="mt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCancelTarget(null)}
                >
                  تراجع
                </Button>
                <Button type="submit" variant="danger" loading={cancelling}>
                  تأكيد الإلغاء
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

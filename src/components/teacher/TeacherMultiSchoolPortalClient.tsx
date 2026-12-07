"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookText,
  Building2,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Search,
  Send,
  Settings,
  Sparkles,
  Video,
  XCircle,
} from "lucide-react";
import {
  applyTeacherToSchoolAction,
  type TeacherMultiSchoolPortalData,
  type TeacherPortalSchoolItem,
} from "@/application/teacher-portal/actions";
import { MotionReveal, MotionStaggerCard, MotionStaggerGrid } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { formatArabicNumber } from "@/lib/formatters";

export interface TeacherMultiSchoolPortalClientProps {
  readonly data: TeacherMultiSchoolPortalData;
}

/**
 * Global Multi-School Teacher Portal (/teacher):
 * Separates Approved Schools (click to open dedicated console)
 * from Available Schools (searchable directory with live apply/pending/rejected status).
 */
export function TeacherMultiSchoolPortalClient({
  data,
}: TeacherMultiSchoolPortalClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = React.useState("");
  const [selectedSchool, setSelectedSchool] =
    React.useState<TeacherPortalSchoolItem | null>(null);
  const [noteAr, setNoteAr] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleCopyPublicProfile = async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://madrasaty-eg.vercel.app";
    const url = `${origin}/teachers/${data.teacherCode}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({
        title: "تم نسخ رابط صفحتك العامة ✓",
        description: url,
        variant: "success",
      });
    } catch {
      toast({ title: "انسخ الرابط يدوياً", description: url, variant: "info" });
    }
  };

  const filteredAvailable = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.availableSchools;
    return data.availableSchools.filter(
      (s) =>
        s.nameAr.toLowerCase().includes(q) ||
        s.governorate.toLowerCase().includes(q) ||
        s.directorate.toLowerCase().includes(q)
    );
  }, [data.availableSchools, query]);

  const handleApply = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedSchool) return;
    setSubmitting(true);
    try {
      const res = await applyTeacherToSchoolAction({
        schoolId: selectedSchool.schoolId,
        noteAr: noteAr.trim() || null,
      });

      if (!res.ok) {
        toast({
          title: "تعذر إرسال الطلب",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      toast({
        title: "تم إرسال طلب الانضمام بنجاح ✓",
        description: `وصل طلبك لإدارة ${selectedSchool.nameAr} وسيظهر لك الاعتماد هنا.`,
        variant: "success",
      });
      setSelectedSchool(null);
      setNoteAr("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      {/* Header Banner */}
      <MotionReveal className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="art-pedestal flex h-18 w-18 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-1">
              <Image
                src="/images/role-teacher-3d.webp"
                alt={data.fullName}
                width={64}
                height={64}
                className="h-full w-full object-contain p-0.5"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" size="sm" dot>
                  بوابة المعلم متعددة المدارس
                </Badge>
                <Badge variant="mono" size="sm">
                  {data.teacherCode}
                </Badge>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
                أهلاً أ/ {data.fullName}
              </h1>
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                {data.specialtyAr} · خبرة {formatArabicNumber(data.experienceYears)} سنوات
                {data.qualificationsAr ? ` · ${data.qualificationsAr}` : ""}
              </p>
              {data.teachingSubjects.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {data.teachingSubjects.slice(0, 6).map((subj) => (
                    <Badge key={subj} variant="primary" size="sm">
                      {subj}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.approvedSchools[0] && (
              <Link
                href={`/s/${data.approvedSchools[0].slug}/teacher`}
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                <span>الحصص والتحضير</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            )}
            <Link
              href={`/teachers/${data.teacherCode}`}
              className={buttonVariants({ variant: "gold", size: "md" })}
            >
              <ExternalLink className="h-4 w-4" />
              <span>صفحتي العامة</span>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleCopyPublicProfile}
              leftIcon={<Copy className="h-4 w-4" />}
            >
              نسخ الرابط
            </Button>
          </div>
        </div>

        {/* 4-Tile Teacher Toolkit Strip (Mobile-First) */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link
            href="/teacher/booklets"
            className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition-colors hover:border-[#C98718]/50"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#011738] text-[#F8C647]">
              <BookText className="h-4 w-4" />
            </span>
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              المذكرات PDF
            </p>
            <p className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {formatArabicNumber(data.bookletsCount)} منشورة
            </p>
          </Link>

          <Link
            href="/teacher/quizzes"
            className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition-colors hover:border-[#C98718]/50"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              الامتحانات
            </p>
            <p className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {formatArabicNumber(data.quizzesCount)} اختبار ·{" "}
              {formatArabicNumber(data.totalQuizAttemptsCount)} تسليم
            </p>
          </Link>

          <Link
            href={`/teachers/${data.teacherCode}`}
            className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition-colors hover:border-[#C98718]/50"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#C98718] text-[#011738]">
              <Sparkles className="h-4 w-4" />
            </span>
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              معاينة صفحتي
            </p>
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              كود {data.teacherCode}
            </p>
          </Link>

          <Link
            href="/settings"
            className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition-colors hover:border-[#C98718]/50"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[#012B65] ring-1 ring-[var(--border-hairline)] dark:text-[#F8C647]">
              <Settings className="h-4 w-4" />
            </span>
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              تعديل بياناتي
            </p>
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              المواد والواتساب
            </p>
          </Link>
        </div>

        {/* Concise Quick-Start Checklist for New Teachers */}
        {(data.teachingSubjects.length === 0 ||
          data.bookletsCount + data.quizzesCount === 0) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C98718]/35 bg-[#E9F1FD]/75 px-4 py-3 text-xs font-bold text-[#011738] dark:border-[#E6A82A]/35 dark:bg-[#081E42] dark:text-[#F8C647]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2
                  className={
                    data.teachingSubjects.length > 0
                      ? "h-4 w-4 text-emerald-600"
                      : "h-4 w-4 opacity-45"
                  }
                />
                ١. حدد موادك وصفوفك
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2
                  className={
                    data.bookletsCount + data.quizzesCount > 0
                      ? "h-4 w-4 text-emerald-600"
                      : "h-4 w-4 opacity-45"
                  }
                />
                ٢. أضف مذكرة أو امتحاناً
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 opacity-45" />
                ٣. شارك رابط صفحتك للطلاب
              </span>
            </div>
            <Link
              href={
                data.teachingSubjects.length === 0
                  ? "/settings"
                  : "/teacher/quizzes"
              }
              className="underline"
            >
              {data.teachingSubjects.length === 0 ? "إكمال المواد ←" : "إضافة امتحان ←"}
            </Link>
          </div>
        )}
      </MotionReveal>

      {/* Section 1: Approved Schools */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
            المدارس المعتمدة ({formatArabicNumber(data.approvedSchools.length)})
          </h2>
        </div>

        {data.approvedSchools.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="art-pedestal h-20 w-20 overflow-hidden rounded-2xl p-1">
              <Image
                src="/images/empty-calm-3d.webp"
                alt="لا توجد مدارس معتمدة"
                width={72}
                height={72}
                className="h-full w-full object-contain p-0.5"
              />
            </div>
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              لا توجد مدارس معتمدة بعد
            </h3>
          </Card>
        ) : (
          <MotionStaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.approvedSchools.map((school) => (
              <MotionStaggerCard key={school.schoolId}>
                <Card className="hover-lift-card flex h-full flex-col justify-between gap-4 border-t-4 border-t-emerald-500 p-6">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Badge variant="success" size="sm" dot>
                          معتمد للعمل بالمدرسة
                        </Badge>
                        <h3 className="mt-2 text-lg font-extrabold text-[#0A1F44] dark:text-white">
                          {school.nameAr}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {school.governorate} · {school.directorate}
                        </p>
                      </div>
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-5 w-5" />
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 text-center">
                      <div>
                        <p className="text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                          {formatArabicNumber(school.teacherSessionsCount)}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          إجمالي الحصص
                        </p>
                      </div>
                      <div>
                        <p className="text-base font-extrabold tabular-nums text-[#2563EB] dark:text-cyan-300">
                          {formatArabicNumber(school.upcomingSessionsCount)}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          حصص قادمة
                        </p>
                      </div>
                      <div>
                        <p className="text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {formatArabicNumber(school.lecturesCount)}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          محاضرات مسجلة
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Link
                      href={`/s/${school.slug}/teacher`}
                      className={buttonVariants({
                        variant: "primary",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      <span>الحصص والتحضير</span>
                      <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/s/${school.slug}/teacher/book-hall`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>حجز قاعة</span>
                    </Link>
                    <Link
                      href={`/s/${school.slug}/teacher/lectures`}
                      className={buttonVariants({
                        variant: "emerald",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      <Video className="h-4 w-4" />
                      <span>المحاضرات</span>
                    </Link>
                  </div>
                </Card>
              </MotionStaggerCard>
            ))}
          </MotionStaggerGrid>
        )}
      </section>

      {/* Section 2: Available Schools to Apply */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
            المدارس المتاحة ({formatArabicNumber(data.availableSchools.length)})
          </h2>
          <div className="w-full sm:w-72">
            <Input
              placeholder="ابحث باسم المدرسة أو المحافظة..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>

        {filteredAvailable.length === 0 ? (
          <Card className="p-6 text-center text-sm text-[var(--text-muted)]">
            لا توجد مدارس متاحة أخرى مطابقة لبحثك حالياً.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAvailable.map((school) => {
              const isPending = school.membershipStatus === "pending";
              const isRejected = school.membershipStatus === "rejected";
              return (
                <Card
                  key={school.schoolId}
                  className="flex flex-col justify-between gap-4 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF5FF] text-[#2563EB] dark:bg-blue-500/15 dark:text-cyan-300">
                        <Building2 className="h-5 w-5" />
                      </span>

                      {isPending ? (
                        <Badge variant="warning" size="sm">
                          <Clock className="h-3.5 w-3.5" />
                          <span>قيد مراجعة الإدارة</span>
                        </Badge>
                      ) : isRejected ? (
                        <Badge variant="danger" size="sm">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>مرفوض مؤقتاً</span>
                        </Badge>
                      ) : (
                        <Badge variant="info" size="sm">
                          متاح للتقديم
                        </Badge>
                      )}
                    </div>

                    <h3 className="mt-3 text-base font-extrabold text-[var(--text-primary)]">
                      {school.nameAr}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {school.governorate} · {school.directorate}
                    </p>

                    {isRejected && school.rejectionReasonAr && (
                      <p className="mt-2 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-200">
                        ملاحظة الإدارة: {school.rejectionReasonAr}
                      </p>
                    )}
                  </div>

                  {isPending ? (
                    <Button variant="secondary" size="md" fullWidth disabled>
                      تم إرسال طلبك بانتظار الاعتماد ✓
                    </Button>
                  ) : (
                    <Button
                      variant={isRejected ? "outline" : "primary"}
                      size="md"
                      fullWidth
                      onClick={() => {
                        setSelectedSchool(school);
                        setNoteAr("");
                      }}
                      leftIcon={<Send className="h-4 w-4" />}
                    >
                      {isRejected ? "إعادة تقديم الطلب" : "تقديم طلب انضمام"}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Application Note Modal */}
      <Dialog
        open={selectedSchool !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedSchool(null);
        }}
      >
        <DialogContent>
          {selectedSchool && (
            <>
              <DialogHeader>
                <DialogTitle>تقديم طلب انضمام لمدرسة</DialogTitle>
                <DialogDescription>{selectedSchool.nameAr}</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleApply} className="mt-4 flex flex-col gap-4">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 text-xs text-[var(--text-secondary)]">
                  سيتم إرسال ملفك الكامل ({data.fullName} · {data.specialtyAr} ·{" "}
                  {data.qualificationsAr || "مؤهل معتمد"}) لإدارة المدرسة للمراجعة وتحديد المواد.
                </div>

                <Input
                  label="ملاحظة لإدارة المدرسة (اختياري)"
                  placeholder="اكتب نبذة مختصرة عن المواد والصفوف التي تدرّسها..."
                  value={noteAr}
                  onChange={(e) => setNoteAr(e.target.value)}
                />

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedSchool(null)}
                  >
                    إلغاء
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submitting}
                    leftIcon={<Send className="h-4 w-4" />}
                  >
                    إرسال طلب الانضمام
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

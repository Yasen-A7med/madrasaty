"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  Mail,
  Phone,
  Search,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import {
  reviewTeacherMembershipAction,
  type AdminTeacherJoinRequestItem,
  type SchoolAdminTeachersManagementData,
} from "@/application/teacher-portal/actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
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
import { formatArabicNumber, formatCairoDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface TeachersApprovalClientProps {
  readonly data: SchoolAdminTeachersManagementData;
}

/**
 * Rebuilt School Admin Teachers Console (Requirement 13):
 * 1) Approved Teachers Directory (Full Name, Contact, Subjects, Total Sessions Count).
 * 2) Incoming Teacher Join Requests — clicking an applicant opens a full profile review modal
 *    with subject assignment + Approve / Reject decisions.
 */
export function TeachersApprovalClient({ data }: TeachersApprovalClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [search, setSearch] = React.useState("");
  const [selectedApplicant, setSelectedApplicant] =
    React.useState<AdminTeacherJoinRequestItem | null>(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = React.useState<string[]>([]);
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const openApplicantModal = (req: AdminTeacherJoinRequestItem) => {
    setSelectedApplicant(req);
    setSelectedSubjectIds([]);
    setRejectionReason(req.rejectionReasonAr ?? "");
  };

  const toggleSubject = (subId: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subId) ? prev.filter((id) => id !== subId) : [...prev, subId]
    );
  };

  const handleReviewDecision = async (decision: "approved" | "rejected") => {
    if (!selectedApplicant) return;
    if (decision === "rejected" && rejectionReason.trim().length < 3) {
      toast({
        title: "ملاحظة مطلوبة",
        description: "يرجى توضيح سبب الرفض (٣ أحرف على الأقل) ليصل للمعلم.",
        variant: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await reviewTeacherMembershipAction({
        schoolSlug: data.schoolSlug,
        teacherId: selectedApplicant.teacherId,
        decision,
        subjectIds: decision === "approved" ? selectedSubjectIds : [],
        rejectionReasonAr:
          decision === "rejected" ? rejectionReason.trim() : null,
      });

      if (!res.ok) {
        toast({
          title: "تعذر تنفيذ القرار",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      toast({
        title:
          decision === "approved"
            ? "تم اعتماد المعلم وإضافته للمدرسة ✓"
            : "تم حفظ قرار رفض الطلب",
        variant: decision === "approved" ? "success" : "info",
      });
      setSelectedApplicant(null);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const filteredApproved = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.approvedTeachers;
    return data.approvedTeachers.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        t.specialtyAr.toLowerCase().includes(q) ||
        t.teacherCode.toLowerCase().includes(q)
    );
  }, [data.approvedTeachers, search]);

  return (
    <div className="flex flex-col gap-8">
      {/* KPI Header */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-bold text-[var(--text-muted)]">
              المعلمون المعتمدون
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatArabicNumber(data.approvedTeachers.length)}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <UserCheck className="h-5 w-5" />
          </span>
        </Card>

        <Card className="flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-bold text-[var(--text-muted)]">
              طلبات الانضمام الواردة
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-300">
              {formatArabicNumber(data.pendingRequests.length)}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </span>
        </Card>

        <Card className="flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-bold text-[var(--text-muted)]">
              إجمالي الحصص المسجلة بالمدرسة
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#2563EB] dark:text-cyan-300">
              {formatArabicNumber(
                data.approvedTeachers.reduce(
                  (acc, t) => acc + t.totalSessionsCount,
                  0
                )
              )}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF5FF] text-[#2563EB] dark:bg-blue-500/15 dark:text-cyan-300">
            <CalendarDays className="h-5 w-5" />
          </span>
        </Card>
      </div>

      {/* Section 1: Incoming Join Requests */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              طلبات انضمام المعلمين الواردة ({formatArabicNumber(data.pendingRequests.length)})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              انقر على أي طلب لعرض السيرة الكاملة للمعلم وتعيين المواد والموافقة أو الرفض
            </p>
          </div>
        </div>

        {data.pendingRequests.length === 0 ? (
          <Card className="flex items-center gap-3 p-5 text-sm text-[var(--text-secondary)]">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>لا توجد طلبات انضمام معلقة حالياً.</span>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.pendingRequests.map((req) => (
              <Card
                key={req.teacherId}
                variant="interactive"
                onClick={() => openApplicantModal(req)}
                className="flex cursor-pointer flex-col justify-between gap-4 border-r-4 border-r-amber-500 p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        {req.fullName}
                      </h3>
                      <Badge variant="warning" size="sm">
                        طلب جديد
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#2563EB] dark:text-cyan-300">
                      {req.specialtyAr}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {req.qualificationsAr || "مؤهل تربوي"} · خبرة{" "}
                      {formatArabicNumber(req.experienceYears)} سنوات
                    </p>
                  </div>
                  <Badge variant="mono" size="sm">
                    {req.teacherCode}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <span className="text-xs text-[var(--text-muted)]">
                    تاريخ التقديم: {formatCairoDate(req.appliedAt)}
                  </span>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      openApplicantModal(req);
                    }}
                    leftIcon={<Eye className="h-4 w-4" />}
                  >
                    استعراض الملف والقرار
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Approved Teachers Directory */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              قائمة المعلمين المعتمدين ({formatArabicNumber(data.approvedTeachers.length)})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              تتضمن الاسم الكامل وبيانات التواصل والمواد وإجمالي الحصص المنفذة بالمدرسة
            </p>
          </div>
          <div className="w-full sm:w-72">
            <Input
              placeholder="بحث بالاسم أو التخصص..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>

        {filteredApproved.length === 0 ? (
          <Card className="p-6 text-center text-sm text-[var(--text-muted)]">
            لا يوجد معلمون مطابقون للبحث حالياً.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredApproved.map((t) => (
              <Card key={t.teacherId} className="flex flex-col justify-between gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF5FF] text-[#2563EB] dark:bg-blue-500/15 dark:text-cyan-300">
                      <Users className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#0A1F44] dark:text-white">
                          {t.fullName}
                        </h3>
                        <Badge variant="mono" size="sm">
                          {t.teacherCode}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-[#2563EB] dark:text-cyan-300">
                        {t.specialtyAr}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t.qualificationsAr || "مؤهل معتمد"} · خبرة{" "}
                        {formatArabicNumber(t.experienceYears)} سنوات
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-3 py-2 text-center">
                    <p className="text-lg font-extrabold tabular-nums text-[#0A1F44] dark:text-cyan-300">
                      {formatArabicNumber(t.totalSessionsCount)}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                      إجمالي الحصص
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                  {t.email && (
                    <span className="inline-flex items-center gap-1" dir="ltr">
                      <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {t.email}
                    </span>
                  )}
                  {t.phone && (
                    <span className="inline-flex items-center gap-1" dir="ltr">
                      <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      {t.phone}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {t.assignedSubjects.length > 0 ? (
                      t.assignedSubjects.map((s) => (
                        <Badge key={s.id} variant="neutral" size="sm">
                          {s.nameAr}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="info" size="sm">
                        كافة مواد البكالوريا بالمدرسة
                      </Badge>
                    )}
                  </div>
                  {t.upcomingSessionsCount > 0 && (
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {formatArabicNumber(t.upcomingSessionsCount)} حصة قادمة
                    </span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Previously Rejected Requests (reconsiderable anytime) */}
      {data.rejectedRequests.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-[var(--text-muted)]">
            طلبات مرفوضة سابقاً ({formatArabicNumber(data.rejectedRequests.length)})
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.rejectedRequests.map((req) => (
              <Card
                key={req.teacherId}
                className="flex items-center justify-between gap-3 p-4 opacity-85"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {req.fullName} · {req.specialtyAr}
                  </p>
                  {req.rejectionReasonAr && (
                    <p className="text-xs text-red-600 dark:text-red-300">
                      {req.rejectionReasonAr}
                    </p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openApplicantModal(req)}
                >
                  إعادة المراجعة
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Full Teacher Application Profile Review Modal */}
      <Dialog
        open={selectedApplicant !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedApplicant(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {selectedApplicant && (
            <>
              <DialogHeader>
                <DialogTitle>ملف طلب انضمام معلم للمدرسة</DialogTitle>
                <DialogDescription>
                  مراجعة كافة البيانات المقدمة واتخاذ قرار الاعتماد أو الرفض
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--text-muted)]">الاسم الكامل</p>
                    <p className="text-sm font-extrabold text-[var(--text-primary)]">
                      {selectedApplicant.fullName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[var(--text-muted)]">كود المعلم</p>
                    <p className="font-mono text-sm font-bold text-[#2563EB] dark:text-cyan-300" dir="ltr">
                      {selectedApplicant.teacherCode}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[var(--text-muted)]">التخصص الدراسي</p>
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      <BookOpen className="h-4 w-4 text-[#2563EB]" />
                      {selectedApplicant.specialtyAr}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[var(--text-muted)]">المؤهل والخبرة</p>
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      <Award className="h-4 w-4 text-amber-600" />
                      {selectedApplicant.qualificationsAr || "غير مذكور"} (
                      {formatArabicNumber(selectedApplicant.experienceYears)} سنوات)
                    </p>
                  </div>
                  {selectedApplicant.email && (
                    <div>
                      <p className="text-xs font-bold text-[var(--text-muted)]">البريد الإلكتروني</p>
                      <p className="text-sm font-medium text-[var(--text-primary)]" dir="ltr">
                        {selectedApplicant.email}
                      </p>
                    </div>
                  )}
                  {selectedApplicant.phone && (
                    <div>
                      <p className="text-xs font-bold text-[var(--text-muted)]">الهاتف</p>
                      <p className="text-sm font-medium text-[var(--text-primary)]" dir="ltr">
                        {selectedApplicant.phone}
                      </p>
                    </div>
                  )}
                </div>

                {selectedApplicant.applicationNoteAr && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-sm text-[#0A1F44] dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-100">
                    <p className="text-xs font-bold opacity-75">رسالة المعلم:</p>
                    <p className="mt-0.5">{selectedApplicant.applicationNoteAr}</p>
                  </div>
                )}

                {/* Subject Assignment Checklist */}
                {data.schoolSubjects.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <GraduationCap className="h-4 w-4 text-[#2563EB]" />
                      <span>تعيين المواد المصرّح بتدريسها (اختياري — البكالوريا):</span>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {data.schoolSubjects.map((sub) => {
                        const checked = selectedSubjectIds.includes(sub.id);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => toggleSubject(sub.id)}
                            className={cn(
                              "cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors",
                              checked
                                ? "border-[#2563EB] bg-[#2563EB] text-white"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#2563EB]/50"
                            )}
                          >
                            {sub.nameAr}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <Input
                  label="سبب الرفض (مطلوب فقط عند الرفض)"
                  placeholder="مثال: نحتاج تقديم شهادة خبرة أو استيفاء تخصص البكالوريا..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedApplicant(null)}
                    disabled={submitting}
                  >
                    إغلاق
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    loading={submitting}
                    onClick={() => handleReviewDecision("rejected")}
                    leftIcon={<XCircle className="h-4 w-4" />}
                  >
                    رفض الطلب
                  </Button>
                  <Button
                    type="button"
                    variant="emerald"
                    loading={submitting}
                    onClick={() => handleReviewDecision("approved")}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    اعتماد المعلم بالمدرسة
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

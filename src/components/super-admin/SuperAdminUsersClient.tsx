"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import {
  deleteUserAccountBySuperAdminAction,
  updateUserAccountBySuperAdminAction,
  type SuperAdminUserEntry,
  type SuperAdminUsersBundle,
} from "@/application/schools/actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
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
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { matchesArabicQuery } from "@/lib/arabic-search";
import { getUserRoleLabel } from "@/lib/formatters";

export interface SuperAdminUsersClientProps {
  readonly data: SuperAdminUsersBundle;
}

type AssignableRole = "student" | "teacher" | "school_admin";

interface UserDraft {
  readonly role: AssignableRole;
  readonly schoolId: string;
  readonly specialtyAr: string;
  readonly gradeId: string;
  readonly trackId: string;
  readonly selectedElectiveSubjectId: string;
  readonly isActive: boolean;
}

export function SuperAdminUsersClient({ data }: SuperAdminUsersClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<SuperAdminUserEntry | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [drafts, setDrafts] = React.useState<Record<string, UserDraft>>({});

  const getDraft = (u: SuperAdminUserEntry): UserDraft => {
    const existing = drafts[u.id];
    if (existing) return existing;
    const safeRole: AssignableRole =
      u.role === "super_admin" ? "school_admin" : u.role;
    return {
      role: safeRole,
      schoolId: u.schoolId ?? "",
      specialtyAr: u.specialtyAr ?? "",
      gradeId: u.gradeId ?? "",
      trackId: u.trackId ?? "",
      selectedElectiveSubjectId: u.selectedElectiveSubjectId ?? "",
      isActive: u.isActive,
    };
  };

  const updateDraft = (
    userId: string,
    u: SuperAdminUserEntry,
    patch: Partial<UserDraft>
  ) => {
    const prev = getDraft(u);
    const nextSchoolId = patch.schoolId !== undefined ? patch.schoolId : prev.schoolId;
    const schoolObj = data.schools.find((s) => s.id === nextSchoolId);
    const schoolGrades = schoolObj?.grades ?? [];

    const rawGradeId = patch.gradeId !== undefined ? patch.gradeId : prev.gradeId;
    const validGrade =
      schoolGrades.find((g) => g.id === rawGradeId) ??
      schoolGrades.find((g) => g.code === "SEC_2_BACC") ??
      schoolGrades[0] ??
      null;

    const rawTrackId = patch.trackId !== undefined ? patch.trackId : prev.trackId;
    const validTrack =
      validGrade?.tracks.find((t) => t.id === rawTrackId) ??
      validGrade?.tracks[0] ??
      null;

    const rawElective =
      patch.selectedElectiveSubjectId !== undefined
        ? patch.selectedElectiveSubjectId
        : prev.selectedElectiveSubjectId;
    const validElective =
      validTrack && validTrack.electives.some((el) => el.id === rawElective)
        ? rawElective
        : (validTrack?.electives[0]?.id ?? "");

    const nextDraft: UserDraft = {
      role: patch.role ?? prev.role,
      schoolId: nextSchoolId,
      specialtyAr: patch.specialtyAr !== undefined ? patch.specialtyAr : prev.specialtyAr,
      gradeId: validGrade?.id ?? "",
      trackId: validTrack?.id ?? "",
      selectedElectiveSubjectId: validElective,
      isActive: patch.isActive !== undefined ? patch.isActive : prev.isActive,
    };
    setDrafts((curr) => ({
      ...curr,
      [userId]: nextDraft,
    }));
  };

  const handleSaveUser = async (u: SuperAdminUserEntry) => {
    if (u.role === "super_admin") return;
    const d = getDraft(u);
    setBusyId(u.id);
    try {
      const res = await updateUserAccountBySuperAdminAction({
        userId: u.id,
        role: d.role,
        schoolId: d.schoolId ? d.schoolId : null,
        isActive: d.isActive,
        specialtyAr: d.role === "teacher" ? (d.specialtyAr.trim() || null) : null,
        gradeId: d.role === "student" ? (d.gradeId || null) : null,
        trackId: d.role === "student" ? (d.trackId || null) : null,
        selectedElectiveSubjectId:
          d.role === "student" ? (d.selectedElectiveSubjectId || null) : null,
      });
      if (!res.ok) {
        toast({ title: "تعذر التحديث", description: res.error.message, variant: "error" });
        return;
      }
      setDrafts((curr) => {
        const next = { ...curr };
        delete next[u.id];
        return next;
      });
      toast({
        title: `تم تحديث دور ${u.fullName} إلى (${getUserRoleLabel(d.role, "ar")}) ✓`,
        variant: "success",
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteUserAccountBySuperAdminAction({
        userId: deleteTarget.id,
      });
      if (!res.ok) {
        toast({ title: "تعذر الحذف", description: res.error.message, variant: "error" });
        return;
      }
      toast({
        title: `تم حذف حساب ${deleteTarget.fullName} نهائياً ✓`,
        variant: "success",
      });
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  const filtered = React.useMemo(() => {
    return data.users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!query.trim()) return true;
      return (
        matchesArabicQuery(u.fullName, query) ||
        matchesArabicQuery(u.email, query) ||
        matchesArabicQuery(u.phone, query)
      );
    });
  }, [data.users, query, roleFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            المستخدمون والصلاحيات
          </h1>
        </div>
        <Badge variant="primary" size="md">
          <Users className="h-4 w-4" />
          <span>{filtered.length} حساب</span>
        </Badge>
      </div>

      <Card className="rounded-3xl">
        <CardHeader className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              type="search"
              placeholder="ابحث بالاسم أو البريد أو الهاتف..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-base font-medium text-[var(--text-primary)]"
          >
            <option value="all">جميع الأدوار</option>
            <option value="super_admin">المشرف العام</option>
            <option value="school_admin">إدارة المدرسة</option>
            <option value="teacher">المعلمون</option>
            <option value="student">الطلاب</option>
          </select>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {filtered.map((u) => {
            const isOwner = u.role === "super_admin";
            const d = getDraft(u);

            return (
              <div
                key={u.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/55 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[var(--text-primary)]">{u.fullName}</p>
                    <Badge
                      variant={
                        isOwner ? "primary" : u.isActive ? "success" : "neutral"
                      }
                      size="sm"
                    >
                      {isOwner && <ShieldCheck className="h-3.5 w-3.5" />}
                      <span>{getUserRoleLabel(u.role as UserRole, "ar")}</span>
                    </Badge>
                    {!u.isActive && (
                      <Badge variant="danger" size="sm">
                        معطّل
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-[var(--text-muted)]" dir="ltr">
                    {u.email || "—"} {u.phone ? `· ${u.phone}` : ""}
                  </p>
                </div>

                {!isOwner ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={d.role}
                      onChange={(e) =>
                        updateDraft(u.id, u, {
                          role: e.target.value as AssignableRole,
                        })
                      }
                      aria-label={`دور ${u.fullName}`}
                      className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                    >
                      <option value="student">طالب</option>
                      <option value="teacher">معلم</option>
                      <option value="school_admin">مدير مدرسة</option>
                    </select>

                    <select
                      value={d.schoolId}
                      onChange={(e) =>
                        updateDraft(u.id, u, { schoolId: e.target.value })
                      }
                      aria-label={`مدرسة ${u.fullName}`}
                      className="min-h-[44px] max-w-[200px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                    >
                      <option value="">بدون مدرسة</option>
                      {data.schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nameAr}
                        </option>
                      ))}
                    </select>

                    {d.role === "teacher" && (
                      <input
                        type="text"
                        value={d.specialtyAr}
                        onChange={(e) =>
                          updateDraft(u.id, u, { specialtyAr: e.target.value })
                        }
                        placeholder="التخصص (مثال: الفيزياء)"
                        aria-label={`تخصص ${u.fullName}`}
                        className="min-h-[44px] w-[170px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    )}

                    {d.role === "student" && (() => {
                      const schoolGrades =
                        data.schools.find((s) => s.id === d.schoolId)?.grades ?? [];
                      const selGrade =
                        schoolGrades.find((g) => g.id === d.gradeId) ?? null;
                      const selTrack =
                        selGrade?.tracks.find((t) => t.id === d.trackId) ?? null;

                      return (
                        <>
                          <select
                            value={d.gradeId}
                            onChange={(e) =>
                              updateDraft(u.id, u, { gradeId: e.target.value })
                            }
                            disabled={!d.schoolId}
                            aria-label={`صف ${u.fullName}`}
                            className="min-h-[44px] max-w-[190px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium disabled:opacity-50"
                          >
                            <option value="">اختر الصف</option>
                            {schoolGrades.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.nameAr}
                              </option>
                            ))}
                          </select>

                          {selGrade?.hasBranchSelection && (
                            <select
                              value={d.trackId}
                              onChange={(e) =>
                                updateDraft(u.id, u, { trackId: e.target.value })
                              }
                              disabled={!d.gradeId}
                              aria-label={`شعبة ${u.fullName}`}
                              className="min-h-[44px] max-w-[180px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium disabled:opacity-50"
                            >
                              <option value="">اختر الشعبة / المسار</option>
                              {selGrade.tracks.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.nameAr}
                                </option>
                              ))}
                            </select>
                          )}

                          {selTrack && selTrack.electives.length > 0 && (
                            <select
                              value={d.selectedElectiveSubjectId}
                              onChange={(e) =>
                                updateDraft(u.id, u, {
                                  selectedElectiveSubjectId: e.target.value,
                                })
                              }
                              aria-label={`مادة تخصص ${u.fullName}`}
                              className="min-h-[44px] max-w-[180px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                            >
                              <option value="">المادة التخصصية</option>
                              {selTrack.electives.map((el) => (
                                <option key={el.id} value={el.id}>
                                  {el.nameAr}
                                </option>
                              ))}
                            </select>
                          )}
                        </>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(u.id, u, { isActive: !d.isActive })
                      }
                      className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
                    >
                      {d.isActive ? "نشط" : "موقوف"}
                    </button>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={busyId === u.id}
                      onClick={() => handleSaveUser(u)}
                      leftIcon={<Save className="h-4 w-4" />}
                    >
                      حفظ
                    </Button>

                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={busyId === u.id}
                      onClick={() => setDeleteTarget(u)}
                      leftIcon={<Trash2 className="h-4 w-4" />}
                    >
                      حذف
                    </Button>
                  </div>
                ) : (
                  <Badge variant="info" size="sm">
                    حساب المالك الحصري
                  </Badge>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تأكيد حذف الحساب نهائياً</DialogTitle>
            <DialogDescription>
              هل أنت متأكد من حذف حساب{" "}
              <strong className="text-[var(--text-primary)]">
                {deleteTarget?.fullName}
              </strong>{" "}
              ({deleteTarget?.email ?? "بدون بريد"})؟ سيؤدي هذا الإجراء إلى إزالة
              الحساب وكافة بياناته وحجوزاته ومحاضراته نهائياً من النظام ولا يمكن
              التراجع عنه.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleting}
              onClick={handleConfirmDelete}
              leftIcon={<Trash2 className="h-4 w-4" />}
            >
              حذف الحساب نهائياً
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

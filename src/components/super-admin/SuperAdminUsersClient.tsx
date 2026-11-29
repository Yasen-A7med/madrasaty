"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save, Search, ShieldCheck, Users } from "lucide-react";
import {
  updateUserAccountBySuperAdminAction,
  type SuperAdminUserEntry,
  type SuperAdminUsersBundle,
} from "@/application/schools/actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { getUserRoleLabel } from "@/lib/formatters";

export interface SuperAdminUsersClientProps {
  readonly data: SuperAdminUsersBundle;
}

type AssignableRole = "student" | "teacher" | "school_admin" | "gate_scanner";

interface UserDraft {
  readonly role: AssignableRole;
  readonly schoolId: string;
  readonly isActive: boolean;
}

export function SuperAdminUsersClient({ data }: SuperAdminUsersClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [drafts, setDrafts] = React.useState<Record<string, UserDraft>>({});

  const getDraft = (u: SuperAdminUserEntry): UserDraft => {
    const existing = drafts[u.id];
    if (existing) return existing;
    const safeRole: AssignableRole =
      u.role === "super_admin" ? "school_admin" : u.role;
    return {
      role: safeRole,
      schoolId: u.schoolId ?? "",
      isActive: u.isActive,
    };
  };

  const updateDraft = (
    userId: string,
    u: SuperAdminUserEntry,
    patch: Partial<UserDraft>
  ) => {
    const prev = getDraft(u);
    const nextDraft: UserDraft = {
      role: patch.role ?? prev.role,
      schoolId: patch.schoolId !== undefined ? patch.schoolId : prev.schoolId,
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

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        (u.phone?.includes(q) ?? false)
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
                          role: e.target.value as
                            | "student"
                            | "teacher"
                            | "school_admin"
                            | "gate_scanner",
                        })
                      }
                      className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                    >
                      <option value="student">طالب</option>
                      <option value="teacher">معلم</option>
                      <option value="school_admin">مدير مدرسة</option>
                      <option value="gate_scanner">مشرف حضور</option>
                    </select>

                    <select
                      value={d.schoolId}
                      onChange={(e) =>
                        updateDraft(u.id, u, { schoolId: e.target.value })
                      }
                      className="min-h-[44px] max-w-[200px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                    >
                      <option value="">بدون مدرسة</option>
                      {data.schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nameAr}
                        </option>
                      ))}
                    </select>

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
    </div>
  );
}

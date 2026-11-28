"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  GraduationCap,
  PlayCircle,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import type { SuperAdminConsoleData } from "@/application/schools/actions";
import {
  MotionReveal,
  MotionStaggerCard,
  MotionStaggerGrid,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface SuperAdminAccessNoticeProps {
  readonly errorCode: string;
  readonly errorMessage: string;
}

export function SuperAdminAccessNotice({
  errorCode,
  errorMessage,
}: SuperAdminAccessNoticeProps) {
  const isUnauth = errorCode === "UNAUTHORIZED";
  return (
    <Card className="mx-auto max-w-xl rounded-3xl">
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <CardTitle className="text-base">
            {isUnauth ? "تسجيل الدخول مطلوب" : "صلاحية المشرف العام فقط"}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {errorMessage}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/login" className={buttonVariants({ variant: "primary", size: "md" })}>
            تسجيل الدخول
          </Link>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "md" })}>
            الرئيسية
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export interface SuperAdminDashboardClientProps {
  readonly data: SuperAdminConsoleData;
}

export function SuperAdminDashboardClient({
  data,
}: SuperAdminDashboardClientProps) {
  const [query, setQuery] = React.useState("");

  const kpiCards = [
    {
      label: "المدارس والسناتر",
      value: data.kpis.activeSchools,
      sub: `${formatArabicNumber(data.kpis.totalSchools)} إجمالي`,
      icon: Building2,
      tone: "text-[#2563EB] bg-blue-50 dark:bg-blue-500/15 dark:text-cyan-300",
    },
    {
      label: "الطلاب النشطون",
      value: data.kpis.totalStudents,
      sub: "تانية ثانوي بكالوريا",
      icon: GraduationCap,
      tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      label: "المعلمون المعتمدون",
      value: data.kpis.totalTeachers,
      sub:
        data.kpis.pendingTeachersCount > 0
          ? `${formatArabicNumber(data.kpis.pendingTeachersCount)} طلب مراجعة`
          : "لا توجد طلبات معلقة",
      icon: UserCheck,
      tone: "text-cyan-700 bg-cyan-50 dark:bg-cyan-500/15 dark:text-cyan-300",
    },
    {
      label: "الحصص والمحاضرات",
      value: data.kpis.activeSessionsCount + data.kpis.totalLecturesCount,
      sub: `${formatArabicNumber(data.kpis.totalBookingsToday)} حجز اليوم`,
      icon: CalendarClock,
      tone: "text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300",
    },
  ] as const;

  const filteredSchools = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.schools;
    return data.schools.filter(
      (s) =>
        s.nameAr.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.governorate.toLowerCase().includes(q)
    );
  }, [data.schools, query]);

  return (
    <div className="flex flex-col gap-6">
      <MotionReveal className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="primary" size="sm" dot>
            القيادة العامة (Super Admin)
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white sm:text-3xl">
            تحكم كامل بالمنصة
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/super-admin/schools"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <Plus className="h-4 w-4" />
            <span>إضافة مدرسة</span>
          </Link>
          <Link
            href="/super-admin/users"
            className={buttonVariants({ variant: "emerald", size: "md" })}
          >
            <Users className="h-4 w-4" />
            <span>إدارة المستخدمين</span>
          </Link>
        </div>
      </MotionReveal>

      <MotionStaggerGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <MotionStaggerCard key={item.label}>
              <Card className="rounded-3xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex h-10 w-10 items-center justify-center rounded-2xl",
                      item.tone
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {formatArabicNumber(item.value)}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{item.sub}</p>
              </Card>
            </MotionStaggerCard>
          );
        })}
      </MotionStaggerGrid>

      <Card className="rounded-3xl">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg font-extrabold">دخول سريع لكل المدارس</CardTitle>
          <div className="w-full sm:max-w-xs">
            <Input
              type="search"
              placeholder="ابحث بالاسم أو المحافظة..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredSchools.map((school) => (
            <div
              key={school.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/60 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-[var(--text-primary)]">
                    {school.nameAr}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {school.governorate} · {school.directorate} ({school.slug})
                  </p>
                </div>
                <Badge variant={school.isActive ? "success" : "neutral"} size="sm">
                  {school.isActive ? "مفعّلة" : "متوقفة"}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/s/${school.slug}/admin`}
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  <span>الإدارة</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/s/${school.slug}/admin/teachers`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  المعلمين
                </Link>
                <Link
                  href={`/s/${school.slug}/teacher`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  حصص المعلم
                </Link>
                <Link
                  href={`/s/${school.slug}/student`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  الطالب
                </Link>
                <Link
                  href={`/s/${school.slug}/lectures`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>المحاضرات</span>
                </Link>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

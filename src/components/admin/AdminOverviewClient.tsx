"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpLeft,
  Building2,
  CalendarClock,
  Download,
  GraduationCap,
  LayoutDashboard,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import type { SchoolAdminDashboardData } from "@/application/academic/actions";
import type { HallOccupancyData } from "@/application/halls/actions";
import { LiveOccupancyBento } from "@/components/admin/LiveOccupancyBento";
import {
  MotionReveal,
  MotionStaggerCard,
  MotionStaggerGrid,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface AdminPortalNavProps {
  readonly schoolSlug: string;
  readonly pendingCount?: number;
}

/**
 * Compact mobile/tablet strip (desktop uses Navy Sidebar).
 */
export function AdminPortalNav({
  schoolSlug,
  pendingCount = 0,
}: AdminPortalNavProps) {
  const pathname = usePathname();
  const base = `/s/${schoolSlug}/admin`;

  const tabs = [
    { href: base, label: "النظرة العامة", icon: LayoutDashboard, active: pathname === base },
    {
      href: `${base}/teachers`,
      label: "اعتماد المعلمين",
      icon: UserCheck,
      active: pathname.startsWith(`${base}/teachers`),
      badge: pendingCount > 0 ? formatArabicNumber(pendingCount) : undefined,
    },
    {
      href: `${base}/halls`,
      label: "إدارة القاعات",
      icon: Building2,
      active: pathname.startsWith(`${base}/halls`),
    },
  ] as const;

  return (
    <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden print:hidden">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap",
              tab.active
                ? "border-[#2563EB] bg-[#2563EB] text-white"
                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{tab.label}</span>
            {"badge" in tab && tab.badge && (
              <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px]">
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

export function AdminAccessNotice({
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
              : "صلاحيات إدارة المدرسة فقط"}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-base text-[var(--text-secondary)]">{errorMessage}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/login"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            تسجيل الدخول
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

export interface AdminOverviewClientProps {
  readonly schoolSlug: string;
  readonly dashboard: SchoolAdminDashboardData;
  readonly occupancy: HallOccupancyData;
}

/**
 * Clean School Admin Command Overview: Baccalaureate student metrics, Teacher approval queue,
 * Live Hall Occupancy grid, and Attendance CSV export (ZERO tax/finance/presentation noise).
 */
export function AdminOverviewClient({
  schoolSlug,
  dashboard,
  occupancy,
}: AdminOverviewClientProps) {
  const { stats, school } = dashboard;

  const metrics = [
    {
      label: "طلاب تانية ثانوي بكالوريا",
      value: formatArabicNumber(stats.totalStudents),
      icon: GraduationCap,
      color: "text-[#2563EB] bg-blue-50 dark:bg-blue-500/15 dark:text-cyan-300",
    },
    {
      label: "المعلمون المعتمدون",
      value: formatArabicNumber(stats.totalTeachers),
      icon: UserCheck,
      color: "text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      label: "طلبات انضمام معلمين",
      value: formatArabicNumber(stats.pendingTeachersCount),
      icon: Users,
      color:
        stats.pendingTeachersCount > 0
          ? "text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300"
          : "text-slate-600 bg-slate-100 dark:bg-white/10 dark:text-slate-300",
    },
    {
      label: "القاعات الفعالة",
      value: formatArabicNumber(stats.totalHalls),
      icon: Building2,
      color: "text-indigo-700 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-300",
    },
    {
      label: "الحصص النشطة",
      value: formatArabicNumber(stats.activeSessionsCount),
      icon: CalendarClock,
      color: "text-cyan-700 bg-cyan-50 dark:bg-cyan-500/15 dark:text-cyan-300",
    },
  ] as const;

  const quickLinks = [
    {
      href: `/s/${schoolSlug}/admin/teachers`,
      title: "المعلمون وطلبات الانضمام",
      subtitle:
        stats.pendingTeachersCount > 0
          ? `${formatArabicNumber(stats.pendingTeachersCount)} طلبات بانتظار المراجعة والاعتماد`
          : "قائمة المعلمين المعتمدين وإجمالي حصص كل معلم",
      icon: UserCheck,
      badge:
        stats.pendingTeachersCount > 0
          ? `${formatArabicNumber(stats.pendingTeachersCount)} قيد المراجعة`
          : "محدث",
    },
    {
      href: `/s/${schoolSlug}/admin/halls`,
      title: "إدارة القاعات ونقل الحصص",
      subtitle: "إضافة القاعات وتعديل السعات ونقل أي حصة لقاعة بديلة دون تعارض",
      icon: Building2,
      badge: `${formatArabicNumber(stats.totalHalls)} قاعة`,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <MotionReveal className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary" size="sm" dot>
              إدارة المدرسة المعتمدة
            </Badge>
            <Badge variant="info" size="sm">
              الصف الثاني الثانوي — البكالوريا
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white sm:text-3xl">
            {school.nameAr}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            لوحة متابعة انتظام الحصص، إشغال المدرجات، واعتماد المعلمين
          </p>
        </div>

        <a
          href={`/api/reports/export?schoolSlug=${encodeURIComponent(schoolSlug)}`}
          className={buttonVariants({ variant: "emerald", size: "md" })}
        >
          <Download className="h-4 w-4" />
          <span>تصدير سجل الحضور (CSV)</span>
        </a>
      </MotionReveal>

      {/* KPI Metrics Strip */}
      <MotionStaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <MotionStaggerCard key={m.label}>
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex h-9 w-9 items-center justify-center rounded-xl",
                      m.color
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0A1F44] dark:text-white">
                  {m.value}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--text-muted)]">
                  {m.label}
                </p>
              </Card>
            </MotionStaggerCard>
          );
        })}
      </MotionStaggerGrid>

      {/* Quick Admin Doorways */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {quickLinks.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="group block">
              <Card variant="interactive" className="flex h-full flex-col justify-between gap-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EEF5FF] text-[#2563EB] dark:bg-blue-500/15 dark:text-cyan-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <Badge variant="neutral" size="sm">
                    {item.badge}
                  </Badge>
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {item.subtitle}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-cyan-300">
                  <span>فتح القسم</span>
                  <ArrowUpLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Live Hall Occupancy Bento Grid */}
      <LiveOccupancyBento schoolSlug={schoolSlug} halls={occupancy.halls} />
    </div>
  );
}

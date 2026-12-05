import * as React from "react";
import { getCurrentUserContext } from "@/application/auth/actions";
import {
  PortalSidebarShell,
  type PortalSidebarNavItem,
} from "@/components/layout/PortalSidebarShell";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export interface SuperAdminLayoutProps {
  readonly children: React.ReactNode;
}

export default async function SuperAdminLayout({
  children,
}: SuperAdminLayoutProps) {
  const userCtx = await getCurrentUserContext().catch(() => null);

  if (!userCtx?.isSuperAdmin) {
    return (
      <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
        <TopNavbar
          brandHref="/"
          links={buildTopNavbarLinks(null, "/super-admin")}
        />
        <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">{children}</main>
      </div>
    );
  }

  const navItems: readonly PortalSidebarNavItem[] = [
    { href: "/super-admin", label: "نظرة عامة", icon: "building" },
    { href: "/super-admin/schools", label: "إدارة المدارس", icon: "plus" },
    { href: "/super-admin/users", label: "المستخدمون والصلاحيات", icon: "users" },
    { href: "/super-admin/security-logs", label: "سجلات النظام", icon: "shield" },
  ];

  return (
    <PortalSidebarShell
      brandSubtitle="القيادة العامة — منصة مدرستي"
      schoolNameAr="لوحة المشرف العام"
      schoolMeta="تحكم كامل بالمنصة"
      roleBadgeAr={getUserRoleLabel("super_admin", "ar")}
      userCodeLabel={userCtx.fullName}
      navItems={navItems}
      backHref="/"
      backLabel="الرئيسية"
    >
      {children}
    </PortalSidebarShell>
  );
}

import * as React from "react";
import { getCurrentUserContext } from "@/application/auth/actions";
import {
  PortalSidebarShell,
  type PortalSidebarNavItem,
} from "@/components/layout/PortalSidebarShell";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";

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
          links={[
            { href: "/", label: "الرئيسية" },
            { href: "/login", label: "تسجيل الدخول" },
          ]}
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
    { href: "/s/ali-bin-abi-talib", label: "المدرسة الافتراضية", icon: "home" },
  ];

  return (
    <PortalSidebarShell
      brandSubtitle="القيادة العامة — مُدَرَّج"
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

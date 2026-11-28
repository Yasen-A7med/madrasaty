import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccountSettingsData } from "@/application/account/actions";
import { AccountSettingsClient } from "@/components/account/AccountSettingsClient";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";

export const metadata: Metadata = {
  title: "إعدادات الحساب",
};

export const dynamic = "force-dynamic";

export interface AccountSettingsPageProps {
  readonly searchParams?: Promise<{ readonly setup?: string }>;
}

export default async function AccountSettingsPage({
  searchParams,
}: AccountSettingsPageProps) {
  const resolved = searchParams ? await searchParams : {};
  const result = await getAccountSettingsData();

  if (!result.ok) {
    redirect("/login");
  }

  const d = result.data;
  const homePortal =
    d.role === "super_admin"
      ? "/super-admin"
      : d.role === "teacher"
        ? "/teacher"
        : d.role === "school_admin" && d.schoolSlug
          ? `/s/${d.schoolSlug}/admin`
          : d.schoolSlug
            ? `/s/${d.schoolSlug}/student`
            : "/";

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={[
          { href: "/", label: "الرئيسية" },
          { href: homePortal, label: "بوابتك" },
          { href: "/settings", label: "إعدادات الحساب", active: true },
        ]}
        user={{
          role: d.role,
          roleLabelAr: getUserRoleLabel(d.role, "ar"),
          codeLabel: d.fullName,
        }}
      />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <AccountSettingsClient
          data={d}
          isInitialSetup={resolved.setup === "1"}
        />
      </main>
    </div>
  );
}

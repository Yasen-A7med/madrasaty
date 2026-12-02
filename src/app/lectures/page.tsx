import type { Metadata } from "next";
import { getCurrentUserContext } from "@/application/auth/actions";
import { getAllSchoolsLecturesCatalog } from "@/application/lectures/actions";
import { GlobalLecturesClient } from "@/components/lectures/GlobalLecturesClient";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "المحاضرات المسجلة — جميع المدارس",
};

export const dynamic = "force-dynamic";

export default async function GlobalLecturesPage() {
  const [result, userCtx] = await Promise.all([
    getAllSchoolsLecturesCatalog(),
    getCurrentUserContext().catch(() => null),
  ]);

  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/lectures"
  );

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={navLinks}
        user={
          userCtx
            ? {
                role: userCtx.role,
                roleLabelAr: getUserRoleLabel(userCtx.role, "ar"),
                codeLabel: userCtx.fullName,
              }
            : null
        }
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {result.ok ? (
          <GlobalLecturesClient data={result.data} />
        ) : (
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {result.error.message}
          </div>
        )}
      </main>
      <SupportFooter />
    </div>
  );
}

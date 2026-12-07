import type { Metadata } from "next";
import { getCurrentUserContext } from "@/application/auth/actions";
import { listPublicTeachersAction } from "@/application/teacher-suite/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeachersDirectoryClient } from "@/components/teachers/TeachersDirectoryClient";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "دليل المعلمين — منصة مدرستي",
  description:
    "تصفح معلمي التعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧، واطلع على محاضراتهم ومذكراتهم وامتحاناتهم التفاعلية.",
  alternates: { canonical: "/teachers" },
};

export const dynamic = "force-dynamic";

export default async function TeachersDirectoryPage() {
  const [teachers, userCtx] = await Promise.all([
    listPublicTeachersAction(),
    getCurrentUserContext().catch(() => null),
  ]);

  return (
    <div className="ambient-mesh flex min-h-dvh flex-col text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks(
          userCtx
            ? {
                role: userCtx.role,
                isSuperAdmin: userCtx.isSuperAdmin,
                schoolSlug: userCtx.schoolSlug,
              }
            : null,
          "/teachers"
        )}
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
      <main className="flex-1 px-4 py-8 sm:px-6">
        <TeachersDirectoryClient teachers={teachers} />
      </main>
      <SupportFooter />
    </div>
  );
}

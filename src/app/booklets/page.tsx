import type { Metadata } from "next";
import { getCurrentUserContext } from "@/application/auth/actions";
import { listPublicBookletsAction } from "@/application/teacher-suite/actions";
import { PublicBookletsClient } from "@/components/booklets/PublicBookletsClient";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "مكتبة المذكرات التعليمية — منصة مدرستي",
  description: "تصفح المذكرات والملخصات الدراسية المصنفة لصفوف التعليم العام العربي ٢٠٢٦/٢٠٢٧.",
  alternates: { canonical: "/booklets" },
};

export const dynamic = "force-dynamic";

export default async function BookletsPage() {
  const [booklets, userCtx] = await Promise.all([
    listPublicBookletsAction(),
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
          "/booklets"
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
        <PublicBookletsClient booklets={booklets} />
      </main>
      <SupportFooter />
    </div>
  );
}

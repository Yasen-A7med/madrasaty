import type { Metadata } from "next";
import { getCurrentUserContext } from "@/application/auth/actions";
import { listPublicQuizzesAction } from "@/application/teacher-suite/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { PublicQuizzesClient } from "@/components/quizzes/PublicQuizzesClient";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "الامتحانات الإلكترونية — منصة مدرستي",
  description: "اختبارات تفاعلية مجانية بتصحيح تلقائي لجميع صفوف التعليم العام العربي ٢٠٢٦/٢٠٢٧.",
  alternates: { canonical: "/quizzes" },
};

export const dynamic = "force-dynamic";

export default async function QuizzesPage() {
  const [quizzes, userCtx] = await Promise.all([
    listPublicQuizzesAction(),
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
          "/quizzes"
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
        <PublicQuizzesClient quizzes={quizzes} />
      </main>
      <SupportFooter />
    </div>
  );
}

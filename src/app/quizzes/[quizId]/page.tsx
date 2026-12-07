import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUserContext } from "@/application/auth/actions";
import { getQuizForStudentAction } from "@/application/teacher-suite/actions";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { QuizRunnerClient } from "@/components/quizzes/QuizRunnerClient";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ quizId: string }>;
}): Promise<Metadata> {
  const { quizId } = await params;
  const quizData = await getQuizForStudentAction(quizId);
  if (!quizData.found) {
    return { title: "امتحان غير متاح — منصة مدرستي" };
  }
  return {
    title: `${quizData.quiz.title_ar} — منصة مدرستي`,
    description: `${quizData.quiz.subject_name_ar} · إعداد أ/ ${quizData.quiz.teacher_name}`,
  };
}

export default async function SingleQuizPage({
  params,
}: {
  params: Promise<{ quizId: string }>;
}) {
  const { quizId } = await params;
  const [quizData, userCtx] = await Promise.all([
    getQuizForStudentAction(quizId),
    getCurrentUserContext().catch(() => null),
  ]);

  if (!quizData.found) {
    notFound();
  }

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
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
      <main className="px-4 py-8 sm:px-6">
        <QuizRunnerClient data={quizData} isAuthenticated={Boolean(userCtx)} />
      </main>
    </div>
  );
}

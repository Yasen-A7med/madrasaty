import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getTeacherQuizzesWorkspaceAction } from "@/application/teacher-suite/actions";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherQuizzesClient } from "@/components/teacher/TeacherQuizzesClient";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "إدارة الامتحانات الإلكترونية — منصة مدرستي",
};

export const dynamic = "force-dynamic";

export default async function TeacherQuizzesPage() {
  const result = await getTeacherQuizzesWorkspaceAction();

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks({ role: "teacher" }, "/teacher/quizzes")}
        user={
          result.ok
            ? {
                role: "teacher",
                roleLabelAr: "معلم",
                codeLabel: result.data.teacherCode || "معلم",
              }
            : null
        }
      />
      <main className="px-4 py-8 sm:px-6">
        {result.ok ? (
          <TeacherQuizzesClient data={result.data} />
        ) : (
          <Card className="mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
            <ShieldAlert className="h-8 w-8 text-amber-600" />
            <h1 className="text-lg font-extrabold">{result.error.message}</h1>
            <Link
              href="/teacher/login"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              تسجيل دخول المعلم
            </Link>
          </Card>
        )}
      </main>
    </div>
  );
}

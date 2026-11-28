import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getTeacherMultiSchoolPortalData } from "@/application/teacher-portal/actions";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherMultiSchoolPortalClient } from "@/components/teacher/TeacherMultiSchoolPortalClient";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "بوابة المعلم متعددة المدارس — مُدَرَّج",
};

export const dynamic = "force-dynamic";

export default async function TeacherHubPage() {
  const result = await getTeacherMultiSchoolPortalData();

  if (!result.ok) {
    return (
      <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
        <TopNavbar
          brandHref="/"
          links={[
            { href: "/", label: "الرئيسية" },
            { href: "/teacher/login", label: "دخول المعلم" },
            { href: "/teacher/register", label: "حساب معلم جديد" },
          ]}
        />
        <main className="mx-auto flex max-w-xl items-center justify-center px-4 py-14">
          <Card className="flex flex-col items-center gap-4 p-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              بوابة المعلم متعددة المدارس
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {result.error.message}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/teacher/login"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                تسجيل دخول المعلم
              </Link>
              <Link
                href="/teacher/register"
                className={buttonVariants({ variant: "outline", size: "md" })}
              >
                تسجيل معلم جديد
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={[
          { href: "/", label: "الرئيسية" },
          { href: "/teacher", label: "بوابة المدارس", active: true },
          { href: "/settings", label: "إعدادات الحساب" },
        ]}
        user={{
          role: "teacher",
          roleLabelAr: "معلم",
          codeLabel: result.data.fullName,
        }}
      />
      <main className="px-4 py-8 sm:px-6">
        <TeacherMultiSchoolPortalClient data={result.data} />
      </main>
    </div>
  );
}

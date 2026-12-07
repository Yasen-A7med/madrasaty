import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { getTeacherMultiSchoolPortalData } from "@/application/teacher-portal/actions";
import { ConvertToTeacherButton } from "@/components/account/ConvertToTeacherButton";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherMultiSchoolPortalClient } from "@/components/teacher/TeacherMultiSchoolPortalClient";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "بوابة المعلم متعددة المدارس — منصة مدرستي",
};

export const dynamic = "force-dynamic";

export default async function TeacherHubPage() {
  const result = await getTeacherMultiSchoolPortalData();

  if (!result.ok) {
    const userCtx = await getCurrentUserContext().catch(() => null);
    const isSignedInStudent = Boolean(userCtx && userCtx.role === "student");

    const navLinks = buildTopNavbarLinks(
      userCtx
        ? {
            role: userCtx.role,
            isSuperAdmin: userCtx.isSuperAdmin,
            schoolSlug: userCtx.schoolSlug,
          }
        : null,
      "/teacher"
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
        <main className="mx-auto flex max-w-xl items-center justify-center px-4 py-14">
          <Card className="flex w-full flex-col items-center gap-4 p-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              {isSignedInStudent
                ? "حسابك مسجّل حالياً كطالب"
                : "بوابة المعلم متعددة المدارس"}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {isSignedInStudent
                ? "إذا كنت معلماً وسجّلت كطالب بالخطأ، لا تحتاج لإنشاء حساب جديد — يمكنك تحويل حسابك الحالي مباشرةً إلى حساب معلم."
                : result.error.message}
            </p>

            {isSignedInStudent ? (
              <div className="mt-1 flex w-full flex-col gap-3">
                <ConvertToTeacherButton />
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Link
                    href={
                      userCtx?.schoolSlug
                        ? `/s/${userCtx.schoolSlug}/student`
                        : "/settings"
                    }
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <span>العودة لبوابة الطالب</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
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
            )}
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks({ role: "teacher" }, "/teacher")}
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

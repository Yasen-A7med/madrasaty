import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  GraduationCap,
  HeartHandshake,
  UserCheck,
} from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { OpenGuideButton } from "@/components/onboarding/OpenGuideButton";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "دليل استخدام المنصة — منصة مدرستي",
  description: "شرح مبسط من ٣ خطوات لاستخدام منصة مدرستي للطلاب والمعلمين وأولياء الأمور.",
  alternates: { canonical: "/guide" },
};

export const dynamic = "force-dynamic";

const GUIDE_CARDS = [
  {
    title: "للطالب",
    badge: "٣ خطوات بسيطة",
    icon: "student" as const,
    ctaHref: "/register",
    ctaLabel: "إنشاء حساب طالب",
    steps: [
      "أنشئ حسابك واختر مدرستك وصفك الدراسي (من أولى ابتدائي لثالثة ثانوي).",
      "تصفح المعلمين والمحاضرات المسجلة ومذكرات PDF لموادك.",
      "احجز حصصك داخل المدرسة أو اختبر نفسك في الامتحانات التفاعلية.",
    ],
  },
  {
    title: "للمعلم",
    badge: "صفحة متكاملة مجاناً",
    icon: "teacher" as const,
    ctaHref: "/teacher/register",
    ctaLabel: "تسجيل كمعلم",
    steps: [
      "سجّل واختر المواد والصفوف التي تدرسها لتحصل على رابط صفحتك العامة.",
      "ارفع مذكراتك وأنشئ امتحانات اختيار من متعدد تصحح تلقائياً.",
      "قدّم طلب انضمام لمدرستك وأدر الحصص وتحضير طلابك.",
    ],
  },
  {
    title: "لولي الأمر",
    badge: "متابعة واضحة",
    icon: "parent" as const,
    ctaHref: "/curriculum",
    ctaLabel: "تصفح المناهج الرسمية",
    steps: [
      "تعرّف على مواد ومجموع كل صف في التعليم العام العربي ٢٠٢٦ / ٢٠٢٧.",
      "استكشف معلمي المنصة ومذكراتهم ومقارنة الثانوية العامة بالبكالوريا.",
      "تواصل مباشرة عبر الدعم الفني إذا احتجت لأي مساعدة.",
    ],
  },
] as const;

export default async function GuidePage() {
  const userCtx = await getCurrentUserContext().catch(() => null);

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
          "/guide"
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

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge variant="gold" size="sm">
              دليل البداية السريعة
            </Badge>
            <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white sm:text-3xl">
              كيف تستخدم منصة مدرستي؟
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
              ملخص قصير وواضح للبدء في أقل من دقيقة على الموبايل أو الكمبيوتر.
            </p>
          </div>
          <OpenGuideButton />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {GUIDE_CARDS.map((card) => (
            <Card key={card.title} className="flex flex-col justify-between gap-5 p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#011738] text-[#F8C647]">
                    {card.icon === "student" ? (
                      <GraduationCap className="h-5 w-5" />
                    ) : card.icon === "teacher" ? (
                      <UserCheck className="h-5 w-5" />
                    ) : (
                      <HeartHandshake className="h-5 w-5" />
                    )}
                  </span>
                  <Badge variant="primary" size="sm">
                    {card.badge}
                  </Badge>
                </div>

                <h2 className="mt-3 text-lg font-extrabold text-[var(--text-primary)]">
                  {card.title}
                </h2>

                <ol className="mt-3 flex flex-col gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                  {card.steps.map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E9F1FD] text-[11px] font-extrabold text-[#012B65] dark:bg-[#081E42] dark:text-[#F8C647]">
                        {idx + 1}
                      </span>
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <Link
                href={card.ctaHref}
                className={buttonVariants({
                  variant: "primary",
                  size: "md",
                  fullWidth: true,
                })}
              >
                <span>{card.ctaLabel}</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Card>
          ))}
        </div>
      </main>

      <SupportFooter />
    </div>
  );
}

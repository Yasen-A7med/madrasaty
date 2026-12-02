import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HelpCircle } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  BACCALAUREATE_FAQ_ITEMS,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  safeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "الأسئلة الشائعة عن البكالوريا المصرية ٢٠٢٦/٢٠٢٧ ومنصة مُدَرَّج",
  description:
    "إجابات دقيقة حول نظام البكالوريا المصرية للصف الثاني الثانوي (٤٠٠ درجة)، المواد المشتركة والتخصصية، الثقافة المالية، امتحانات التحسين في يوليو، وكيفية استخدام منصة مُدَرَّج.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "الأسئلة الشائعة | مُدَرَّج — البكالوريا المصرية ٢٠٢٦/٢٠٢٧",
    description:
      "كل ما يسأل عنه طلاب وأولياء أمور الصف الثاني الثانوي حول البكالوريا المصرية وحجز الحصص المدرسية.",
    url: "/faq",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function FaqPage() {
  const userCtx = await getCurrentUserContext().catch(() => null);
  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/faq"
  );

  const faqJsonLd = buildFaqPageJsonLd(BACCALAUREATE_FAQ_ITEMS);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "الأسئلة الشائعة", path: "/faq" },
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([faqJsonLd, breadcrumbJsonLd]),
        }}
      />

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

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-primary)]">الأسئلة الشائعة</span>
        </nav>

        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[#0A66C2] dark:text-cyan-300">
            <HelpCircle className="h-4 w-4" />
            <span>أسئلة الطلاب وأولياء الأمور</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
            الأسئلة الشائعة عن البكالوريا المصرية ومنصة مُدَرَّج
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            مرجع سريع ومباشر يشرح توزيع درجات الصف الثاني الثانوي ٢٠٢٦/٢٠٢٧، اختيار المسار والمادة التخصصية، وآلية الحجز ومتابعة المحاضرات في منصة مُدَرَّج.
          </p>
        </header>

        <section className="space-y-3">
          {BACCALAUREATE_FAQ_ITEMS.map((item) => (
            <article
              key={item.question}
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <h2 className="text-base font-extrabold text-[var(--text-primary)] sm:text-lg">
                {item.question}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.answer}
              </p>
            </article>
          ))}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              جاهز لاختيار مسارك وحجز أول حصة؟
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              يمكنك مراجعة الدليل التفصيلي للبكالوريا أو الدخول مباشرة لمكتبة المحاضرات المسجلة.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/baccalaureate"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] hover:border-[#0A66C2]"
            >
              <span>دليل البكالوريا ٢٠٢٦/٢٠٢٧</span>
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0A66C2] px-5 py-2 text-sm font-bold text-white hover:bg-[#08529E]"
            >
              <span>إنشاء حساب طالب</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}

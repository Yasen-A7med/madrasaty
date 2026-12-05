import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HelpCircle } from "lucide-react";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  BACCALAUREATE_FAQ_ITEMS,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  safeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "الأسئلة الشائعة عن المناهج المصرية ٢٠٢٦/٢٠٢٧ ومنصة مدرستي",
  description:
    "إجابات دقيقة حول نظام التعليم العام العربي (ابتدائي وإعدادي وثانوية عامة وبكالوريا مصرية ٢٠٢٦/٢٠٢٧) وكيفية استخدام منصة مدرستي.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "الأسئلة الشائعة | منصة مدرستي — Madrasaty",
    description:
      "كل ما يسأل عنه الطلاب وأولياء الأمور حول مناهج التعليم العام العربي والبكالوريا المصرية وحجز الحصص المدرسية.",
    url: "/faq",
    type: "website",
  },
};

export const revalidate = 3600;

export default function FaqPage() {
  const navLinks = buildTopNavbarLinks(null, "/faq");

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

      <TopNavbar brandHref="/" links={navLinks} />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-primary)]">الأسئلة الشائعة</span>
        </nav>

        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[#012B65] dark:text-[#F8C647]">
            <HelpCircle className="h-4 w-4" />
            <span>أسئلة الطلاب وأولياء الأمور</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
            الأسئلة الشائعة عن المناهج المصرية ومنصة مدرستي
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            مرجع سريع ومباشر يشرح نظام التعليم العام العربي ٢٠٢٦/٢٠٢٧، الفرق بين الثانوية العامة والبكالوريا المصرية، وآلية الحجز ومتابعة المحاضرات في منصة مدرستي.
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
              href="/curriculum"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] hover:border-[#C98718]"
            >
              <span>خريطة المناهج ٢٠٢٦/٢٠٢٧</span>
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#011738] px-5 py-2 text-sm font-bold text-[#F8C647] hover:bg-[#012B65]"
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

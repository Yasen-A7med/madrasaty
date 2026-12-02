import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Mail, Phone, ShieldCheck } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  buildBreadcrumbJsonLd,
  ENTITY_CONTACT,
  safeJsonLd,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "عن منصة مُدَرَّج — الهوية المؤسسية والدعم الرسمي",
  description:
    "تعرف على منصة مُدَرَّج التعليمية لتنظيم حجز المدرجات المدرسية والمحاضرات المسجلة لنظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧، والمدارس الشريكة، وقنوات التواصل الرسمية.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "عن منصة مُدَرَّج — Modarrag",
    description:
      "منصة تعليمية مصرية تربط المدارس والمعلمين وطلاب الصف الثاني الثانوي في نظام البكالوريا المصرية.",
    url: "/about",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const userCtx = await getCurrentUserContext().catch(() => null);
  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/about"
  );

  const aboutJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: "عن منصة مُدَرَّج — Modarrag",
    url: `${SITE_URL}/about`,
    mainEntity: {
      "@id": `${SITE_URL}/#organization`,
    },
  };

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "عن منصة مُدَرَّج", path: "/about" },
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([aboutJsonLd, breadcrumbJsonLd]),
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
          <span className="font-semibold text-[var(--text-primary)]">عن منصة مُدَرَّج</span>
        </nav>

        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[#0A66C2] dark:text-cyan-300">
            <Building2 className="h-4 w-4" />
            <span>الهوية المؤسسية — Modarrag Egypt</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
            عن منصة مُدَرَّج لحصص البكالوريا المصرية
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
            تأسست <strong>منصة مُدَرَّج (Modarrag)</strong> لتنظيم حصص المراجعة بالمدرجات المدرسية والمحاضرات الرقمية المسجلة لطلاب ومعلمي الصف الثاني الثانوي في نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧، بما يضمن سعة مقاعد منضبطة، تسجيلاً دقيقاً للحضور، ومكتبة دروس مصنفة طبقاً للمسار والمادة التخصصية.
          </p>
        </header>

        <section className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <span>الالتزام الأكاديمي والمنهجي</span>
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              جميع البيانات الدراسية والمسارات داخل منصة مُدَرَّج مطابقة حرفياً للقرارين الوزاريين رقم ٢١٣ لسنة ٢٠٢٥ ورقم ١٥٠ لسنة ٢٠٢٦ (٣ مواد مشتركة + مادة تخصصية واحدة بإجمالي ٤٠٠ درجة، مع فصل الثقافة المالية والتربية الرياضية خارج المجموع).
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              التواصل والدعم الفني الرسمي
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              مؤسس المنصة: <strong className="text-[var(--text-primary)]">{ENTITY_CONTACT.founderName}</strong>
            </p>
            <div className="mt-3 space-y-2 text-sm">
              <a
                href={`mailto:${ENTITY_CONTACT.email}`}
                className="flex items-center gap-2 text-[#0A66C2] hover:underline dark:text-cyan-300"
              >
                <Mail className="h-4 w-4" />
                <span dir="ltr">{ENTITY_CONTACT.email}</span>
              </a>
              <a
                href={`tel:${ENTITY_CONTACT.telephone}`}
                className="flex items-center gap-2 text-[#0A66C2] hover:underline dark:text-cyan-300"
              >
                <Phone className="h-4 w-4" />
                <span dir="ltr">{ENTITY_CONTACT.telephone}</span>
              </a>
            </div>
          </div>
        </section>

        <section className="flex flex-wrap gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <Link
            href="/baccalaureate"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0A66C2] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#08529E]"
          >
            دليل البكالوريا المصرية ٢٠٢٦/٢٠٢٧
          </Link>
          <Link
            href="/lectures"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[#0A66C2]"
          >
            مكتبة المحاضرات المسجلة
          </Link>
          <Link
            href="/faq"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[#0A66C2]"
          >
            الأسئلة الشائعة
          </Link>
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}

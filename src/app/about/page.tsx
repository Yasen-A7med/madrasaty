import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Mail, Phone, ShieldCheck } from "lucide-react";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  buildBreadcrumbJsonLd,
  ENTITY_CONTACT,
  safeJsonLd,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "عن منصة مدرستي — الهوية المؤسسية والدعم الرسمي",
  description:
    "تعرف على منصة مدرستي (تعلم .. تطور .. تحقق مستقبلك) لتنظيم حجز القاعات الدراسية والمحاضرات المسجلة لجميع صفوف التعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "عن منصة مدرستي — Madrasaty",
    description:
      "منصة تعليمية مصرية تربط المدارس والمعلمين والطلاب من الصف الأول الابتدائي وحتى الثالث الثانوي (عام وبكالوريا).",
    url: "/about",
    type: "website",
  },
};

export const revalidate = 3600;

export default function AboutPage() {
  const navLinks = buildTopNavbarLinks(null, "/about");

  const aboutJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: "عن منصة مدرستي — Madrasaty",
    url: `${SITE_URL}/about`,
    mainEntity: {
      "@id": `${SITE_URL}/#organization`,
    },
  };

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "عن منصة مدرستي", path: "/about" },
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([aboutJsonLd, breadcrumbJsonLd]),
        }}
      />

      <TopNavbar brandHref="/" links={navLinks} />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-primary)]">عن منصة مدرستي</span>
        </nav>

        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[#012B65] dark:text-[#F8C647]">
            <Building2 className="h-4 w-4" />
            <span>الهوية المؤسسية — Madrasaty Egypt</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
            عن منصة مدرستي للتعليم العام المصري
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
            تأسست <strong>منصة مدرستي (Madrasaty)</strong> تحت شعار «تعلم .. تطور .. تحقق مستقبلك» لتنظيم حصص المراجعة بالمدارس والمحاضرات الرقمية المسجلة لجميع صفوف التعليم العام العربي ٢٠٢٦/٢٠٢٧ (الابتدائي والإعدادي والثانوية العامة والبكالوريا المصرية)، بما يضمن سعة مقاعد منضبطة، تسجيلاً دقيقاً للحضور، ومكتبة دروس مصنفة بدقة.
          </p>
        </header>

        <section className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <span>الالتزام الأكاديمي والمنهجي</span>
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              جميع المناهج والصفوف داخل منصة مدرستي مطابقة حرفياً لقرارات وزارة التربية والتعليم المصرية للعام ٢٠٢٦/٢٠٢٧ (١٣٦ و١٣٧ و١٣٨ و٢١٣ و٢٣٤ و١٥٠) في التعليم العام العربي فقط.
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
                className="flex items-center gap-2 text-[#012B65] hover:underline dark:text-[#F8C647]"
              >
                <Mail className="h-4 w-4" />
                <span dir="ltr">{ENTITY_CONTACT.email}</span>
              </a>
              <a
                href={`tel:${ENTITY_CONTACT.telephone}`}
                className="flex items-center gap-2 text-[#012B65] hover:underline dark:text-[#F8C647]"
              >
                <Phone className="h-4 w-4" />
                <span dir="ltr">{ENTITY_CONTACT.telephone}</span>
              </a>
            </div>
          </div>
        </section>

        <section className="flex flex-wrap gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <Link
            href="/curriculum"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#011738] px-5 py-2.5 text-sm font-bold text-[#F8C647] hover:bg-[#012B65]"
          >
            خريطة مناهج ٢٠٢٦/٢٠٢٧
          </Link>
          <Link
            href="/baccalaureate"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[#C98718]"
          >
            دليل البكالوريا المصرية
          </Link>
          <Link
            href="/lectures"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[#C98718]"
          >
            مكتبة المحاضرات المسجلة
          </Link>
          <Link
            href="/faq"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[#C98718]"
          >
            الأسئلة الشائعة
          </Link>
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}

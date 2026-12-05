import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUserContext } from "@/application/auth/actions";
import { getAllSchoolsLecturesCatalog } from "@/application/lectures/actions";
import { GlobalLecturesClient } from "@/components/lectures/GlobalLecturesClient";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";
import { buildBreadcrumbJsonLd, safeJsonLd, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "المحاضرات المسجلة — جميع المدارس",
  description:
    "مكتبة المحاضرات المسجلة لطلاب التعليم العام العربي ٢٠٢٦/٢٠٢٧ عبر منصة مدرستي — تصفية حسب المرحلة والنظام التعليمي والصف والمسار والمادة.",
  alternates: {
    canonical: "/lectures",
  },
  openGraph: {
    title: "مكتبة المحاضرات المسجلة — جميع المدارس | منصة مدرستي",
    description:
      "تصفح المحاضرات المسجلة المصنفة لجميع صفوف التعليم العام العربي (الابتدائي والإعدادي والثانوية العامة والبكالوريا المصرية).",
    url: "/lectures",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function GlobalLecturesPage() {
  const [result, userCtx] = await Promise.all([
    getAllSchoolsLecturesCatalog(),
    getCurrentUserContext().catch(() => null),
  ]);

  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/lectures"
  );

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "مكتبة المحاضرات المسجلة — جميع المدارس",
    url: `${SITE_URL}/lectures`,
    inLanguage: "ar-EG",
    isPartOf: { "@id": `${SITE_URL}/#website` },
  };
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "المحاضرات المسجلة", path: "/lectures" },
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([collectionJsonLd, breadcrumbJsonLd]),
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

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {result.ok ? (
          <GlobalLecturesClient data={result.data} />
        ) : (
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {result.error.message}
          </div>
        )}

        <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            استعرض خريطة المناهج الرسمية لجميع مراحل التعليم العام العربي ٢٠٢٦/٢٠٢٧ أو دليل البكالوريا المصرية.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/curriculum"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-[#C98718]/40 bg-amber-50 px-4 py-2 text-xs font-bold text-[#7A4B02] hover:border-[#C98718] dark:bg-[#E6A82A]/15 dark:text-[#F8C647]"
            >
              خريطة المناهج ٢٠٢٦/٢٠٢٧
            </Link>
            <Link
              href="/baccalaureate"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              دليل البكالوريا ٢٠٢٦/٢٠٢٧
            </Link>
            <Link
              href="/faq"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              الأسئلة الشائعة
            </Link>
          </div>
        </section>
      </main>
      <SupportFooter />
    </div>
  );
}

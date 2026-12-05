import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import {
  CURRICULUM_STAGES,
  OFFICIAL_K12_CURRICULUM,
  SECONDARY_SYSTEMS,
  type OfficialGradeCurriculumSpec,
  type OfficialSubjectMeta,
} from "@/domain/academic/k12-curriculum";
import { getStageStyle, getTrackStyle } from "@/lib/design-tokens";
import { formatArabicNumber } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  buildBreadcrumbJsonLd,
  buildCurriculumGuideJsonLd,
  safeJsonLd,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "خريطة مناهج التعليم العام العربي ٢٠٢٦ / ٢٠٢٧ — ابتدائي وإعدادي وثانوي",
  description:
    "الدليل الرسمي المحدّث لمناهج التعليم العام العربي في مصر ٢٠٢٦ / ٢٠٢٧ عبر منصة مدرستي: الصفوف الابتدائية (١–٦)، الإعدادية (١–٣)، الثانوية العامة (النظام الحديث)، ونظام البكالوريا المصرية.",
  keywords: [
    "مناهج التعليم العام العربي 2026 2027",
    "منصة مدرستي",
    "توزيع درجات المرحلة الابتدائية 2026",
    "المرحلة الإعدادية 280 درجة",
    "الثانوية العامة النظام الحديث 320 درجة",
    "نظام البكالوريا المصرية 600 درجة",
  ],
  alternates: {
    canonical: "/curriculum",
  },
  openGraph: {
    title: "خريطة مناهج التعليم العام العربي ٢٠٢٦ / ٢٠٢٧ | منصة مدرستي",
    description:
      "كل صفوف التعليم العام العربي في مصر (١٥ صفاً ومساراً) على منصة مدرستي — دون مدارس اللغات أو الأزهر.",
    url: "/curriculum",
    type: "article",
  },
};

export const revalidate = 3600;

function SubjectPill({ subject }: { readonly subject: OfficialSubjectMeta }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs",
        subject.isGraded
          ? "border-[#012B65]/15 bg-[#F7FAFF] text-[#011738] dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
      )}
    >
      <span className="font-bold">{subject.nameAr}</span>
      {subject.marks !== null ? (
        <span className="shrink-0 rounded-md bg-[#E9F1FD] px-2 py-0.5 font-extrabold tabular-nums text-[#012B65] dark:bg-[#023577]/60 dark:text-[#F8C647]">
          {formatArabicNumber(subject.marks)} درجة
        </span>
      ) : subject.passThresholdPct !== null ? (
        <span className="shrink-0 rounded-md bg-amber-50 px-2 py-0.5 font-bold tabular-nums text-[#7A4B02] dark:bg-[#E6A82A]/15 dark:text-[#F8C647]">
          نجاح {formatArabicNumber(subject.passThresholdPct)}٪
        </span>
      ) : subject.isGraded ? (
        <span className="shrink-0 rounded-md bg-[#E9F1FD] px-2 py-0.5 text-[11px] font-bold text-[#012B65] dark:bg-[#023577]/60 dark:text-[#F8C647]">
          مادة أساسية
        </span>
      ) : (
        <span className="shrink-0 text-[11px] font-semibold text-[var(--text-muted)]">
          خارج المجموع
        </span>
      )}
    </div>
  );
}

function GradeCurriculumCard({
  grade,
}: {
  readonly grade: OfficialGradeCurriculumSpec;
}) {
  const stageStyle = getStageStyle(grade.stageCode);
  const specializedTracks = grade.tracks.filter((t) => t.code !== "GENERAL");

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span
            className={cn(
              "inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold",
              stageStyle.badgeClass
            )}
          >
            {grade.shortNameAr}
          </span>
          <h3 className="mt-2 text-lg font-extrabold text-[var(--text-primary)]">
            {grade.nameAr}
          </h3>
        </div>
        {grade.totalMarks !== null && (
          <Badge variant="gold" size="sm">
            المجموع: {formatArabicNumber(grade.totalMarks)} درجة
          </Badge>
        )}
      </div>

      {grade.commonGraded.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-extrabold text-[#012B65] dark:text-[#F8C647]">
            المواد الأساسية المضافة للمجموع ({formatArabicNumber(grade.commonGraded.length)})
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {grade.commonGraded.map((sub) => (
              <SubjectPill key={sub.code} subject={sub} />
            ))}
          </div>
        </div>
      )}

      {specializedTracks.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <p className="text-xs font-extrabold text-[var(--text-primary)]">
            الشعب والمسارات التخصصية ({formatArabicNumber(specializedTracks.length)})
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {specializedTracks.map((track) => {
              const tStyle = getTrackStyle(track.code);
              return (
                <div
                  key={track.code}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex rounded-lg border px-2.5 py-0.5 text-xs font-bold",
                        tStyle.badgeClass
                      )}
                    >
                      {track.nameAr}
                    </span>
                    {track.exclusiveElectiveCount === 1 && (
                      <span className="text-[11px] font-bold text-[#7A4B02] dark:text-[#F8C647]">
                        اختيار ١ مادة فقط
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    {track.subjects.map((sub) => (
                      <SubjectPill key={`${track.code}-${sub.code}`} subject={sub} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {grade.commonNonGraded.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-xs font-bold text-[var(--text-muted)]">
            المواد غير المضافة للمجموع / النجاح والرسوب (
            {formatArabicNumber(grade.commonNonGraded.length)})
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {grade.commonNonGraded.map((sub) => (
              <SubjectPill key={sub.code} subject={sub} />
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export default function CurriculumPage() {
  const navLinks = buildTopNavbarLinks(null, "/curriculum");
  const primaryGrades = OFFICIAL_K12_CURRICULUM.filter((g) => g.stageCode === "primary");
  const prepGrades = OFFICIAL_K12_CURRICULUM.filter((g) => g.stageCode === "preparatory");
  const generalSecGrades = OFFICIAL_K12_CURRICULUM.filter(
    (g) => g.stageCode === "secondary" && g.educationSystem === "general"
  );
  const baccSecGrades = OFFICIAL_K12_CURRICULUM.filter(
    (g) => g.stageCode === "secondary" && g.educationSystem === "baccalaureate"
  );

  const guideSchemas = buildCurriculumGuideJsonLd();
  const breadcrumbSchema = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "خريطة المناهج ٢٠٢٦/٢٠٢٧", path: "/curriculum" },
  ]);

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([...guideSchemas, breadcrumbSchema]),
        }}
      />

      <TopNavbar brandHref="/" links={navLinks} />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <nav
          aria-label="مسار التنقل"
          className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]"
        >
          <Link href="/" className="hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-primary)]">
            خريطة مناهج التعليم العام العربي ٢٠٢٦ / ٢٠٢٧
          </span>
        </nav>

        {/* Hero Banner */}
        <header className="relative overflow-hidden rounded-[2rem] border border-[#C98718]/35 bg-gradient-to-br from-[#011738] via-[#012B65] to-[#023577] p-6 text-white shadow-[0_24px_56px_-22px_rgba(1,23,56,0.6)] sm:p-9">
          <div className="flex flex-col gap-4">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#F8C647]/40 bg-[#E6A82A]/15 px-3.5 py-1.5 text-xs font-bold text-[#F8C647]">
              <Sparkles className="h-4 w-4" />
              <span>التعليم العام العربي في مصر ٢٠٢٦ / ٢٠٢٧ · ١٥ صفاً ومساراً معتمداً</span>
            </div>

            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              خريطة المناهج الرسمية — منصة مدرستي
            </h1>

            <p className="max-w-3xl text-sm leading-relaxed text-[#E9F1FD]/90 sm:text-base">
              هيكلة أكاديمية دقيقة مطابقة للقرارات الوزارية السارية في التعليم العام العربي فقط
              (من الصف الأول الابتدائي وحتى الصف الثالث الثانوي في الثانوية العامة ونظام
              البكالوريا المصرية) — ولا تشمل مدارس اللغات أو المعاهد الأزهرية.
            </p>

            {/* Quick Section Anchors */}
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href="#primary"
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                الابتدائي (١–٦)
              </a>
              <a
                href="#preparatory"
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                الإعدادي (١–٣)
              </a>
              <a
                href="#secondary-general"
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                الثانوية العامة (النظام الحديث)
              </a>
              <a
                href="#secondary-baccalaureate"
                className="rounded-xl border border-[#F8C647]/40 bg-[#E6A82A]/20 px-3.5 py-2 text-xs font-bold text-[#F8C647] transition hover:bg-[#E6A82A]/30"
              >
                البكالوريا المصرية
              </a>
            </div>
          </div>
        </header>

        {/* Stage Summary Strip */}
        <section className="grid gap-4 md:grid-cols-3">
          {CURRICULUM_STAGES.map((stage) => (
            <div
              key={stage.code}
              className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm"
            >
              <Badge variant={stage.code === "secondary" ? "gold" : "primary"} size="sm">
                {stage.decreeCitationAr}
              </Badge>
              <h2 className="mt-2.5 text-lg font-extrabold text-[var(--text-primary)]">
                {stage.labelAr}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {stage.summaryAr}
              </p>
            </div>
          ))}
        </section>

        {/* Primary Stage */}
        <section id="primary" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
                ١. المرحلة الابتدائية (الصفوف ١ إلى ٦)
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {CURRICULUM_STAGES[0]?.decreeCitationAr} — المناهج الوطنية العربية الكاملة.
              </p>
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {primaryGrades.map((grade) => (
              <GradeCurriculumCard key={grade.code} grade={grade} />
            ))}
          </div>
        </section>

        {/* Preparatory Stage */}
        <section id="preparatory" className="scroll-mt-24 space-y-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
              ٢. المرحلة الإعدادية (الصفوف ١ إلى ٣)
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {CURRICULUM_STAGES[1]?.decreeCitationAr} — المواد الأساسية المضافة (٢٨٠ درجة).
            </p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {prepGrades.map((grade) => (
              <GradeCurriculumCard key={grade.code} grade={grade} />
            ))}
          </div>
        </section>

        {/* Secondary - General Modern */}
        <section id="secondary-general" className="scroll-mt-24 space-y-4">
          <div>
            <Badge variant="primary" size="sm">
              {SECONDARY_SYSTEMS[0]?.decreeCitationAr}
            </Badge>
            <h2 className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              ٣. الثانوية العامة — النظام الحديث
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {SECONDARY_SYSTEMS[0]?.summaryAr}
            </p>
          </div>
          <div className="grid gap-4">
            {generalSecGrades.map((grade) => (
              <GradeCurriculumCard key={grade.code} grade={grade} />
            ))}
          </div>
        </section>

        {/* Secondary - Egyptian Baccalaureate */}
        <section id="secondary-baccalaureate" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <Badge variant="gold" size="sm">
                {SECONDARY_SYSTEMS[1]?.decreeCitationAr}
              </Badge>
              <h2 className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
                ٤. نظام البكالوريا المصرية (الأول – الثالث الثانوي)
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {SECONDARY_SYSTEMS[1]?.summaryAr}
              </p>
            </div>
            <Link
              href="/baccalaureate"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#012B65] hover:underline dark:text-[#F8C647]"
            >
              <span>الدليل التفصيلي للبكالوريا (٦٠٠ درجة)</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4">
            {baccSecGrades.map((grade) => (
              <GradeCurriculumCard key={grade.code} grade={grade} />
            ))}
          </div>
        </section>

        {/* Scope Clarification & Bottom CTA */}
        <section className="rounded-3xl border border-[#C98718]/30 bg-gradient-to-br from-[#011738] to-[#012B65] p-6 text-white sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F8C647]">
                <ShieldCheck className="h-4 w-4" />
                <span>نظام تعليمي منضبط للتعليم العام العربي فقط</span>
              </div>
              <h2 className="mt-2 text-xl font-extrabold sm:text-2xl">
                جاهز لحجز حصصك ومتابعة محاضرات صفك الدراسي؟
              </h2>
              <p className="mt-1.5 text-sm text-[#E9F1FD]/85">
                سجّل حسابك واختر مرحلتك وصفك وشعبتك لتظهر لك الحصص والمحاضرات المخصصة لمنهجك فوراً.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                href="/register"
                className={buttonVariants({ variant: "gold", size: "lg" })}
              >
                <GraduationCap className="h-4 w-4" />
                <span>إنشاء حساب طالب</span>
              </Link>
              <Link
                href="/lectures"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "border-white/25 bg-white/10 text-white hover:bg-white/20",
                })}
              >
                <BookOpen className="h-4 w-4" />
                <span>تصفح المحاضرات</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}

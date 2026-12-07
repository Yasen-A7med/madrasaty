import type { Metadata } from "next";
import Link from "next/link";
import { BookText, ClipboardCheck, PlayCircle, Users } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { TrackArtwork } from "@/components/brand/TrackIcon";
import { HeroShowcase } from "@/components/landing/HeroShowcase";
import { SchoolDirectorySearch } from "@/components/landing/SchoolDirectorySearch";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import {
  MotionStaggerCard,
  MotionStaggerGrid,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import {
  getActiveSchools,
  getSchoolCatalogBySlug,
  type SchoolCatalogBundle,
} from "@/infrastructure/supabase/catalog";
import { CURRICULUM_STAGES, SECONDARY_SYSTEMS } from "@/domain/academic/k12-curriculum";
import { getTrackStyle } from "@/lib/design-tokens";
import { getPublicEnv } from "@/lib/env";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const env = getPublicEnv();
  const defaultSlug = env.NEXT_PUBLIC_DEFAULT_SCHOOL_SLUG;

  const [schools, catalog, userCtx] = await Promise.all([
    getActiveSchools().catch(() => []),
    getSchoolCatalogBySlug(defaultSlug).catch(
      (): SchoolCatalogBundle | null => null
    ),
    getCurrentUserContext().catch(() => null),
  ]);

  const primarySchool =
    schools.find((s) => s.slug === defaultSlug) ?? schools[0] ?? null;

  let portalHref = primarySchool ? `/s/${primarySchool.slug}` : "/login";
  if (userCtx) {
    if (userCtx.isSuperAdmin) portalHref = "/super-admin";
    else if (userCtx.role === "teacher") portalHref = "/teacher";
    else if (userCtx.role === "school_admin" && userCtx.schoolSlug) {
      portalHref = `/s/${userCtx.schoolSlug}/admin`;
    } else if (userCtx.role === "student" && userCtx.schoolSlug) {
      portalHref = `/s/${userCtx.schoolSlug}/student`;
    } else {
      portalHref = "/settings?setup=1";
    }
  }

  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/"
  );

  const bacGradeId =
    catalog?.grades.find((g) => g.code === "SEC_2_BACC")?.id ??
    catalog?.grades[0]?.id;

  const tracks = (catalog?.tracks ?? []).filter(
    (t) => !bacGradeId || t.grade_id === bacGradeId
  );

  const trackSubjectsMap = new Map<string, { choices: string[] }>();
  if (catalog) {
    for (const track of tracks) {
      const mapped = catalog.trackSubjects
        .filter((ts) => ts.track_id === track.id)
        .map((ts) => catalog.subjects.find((s) => s.id === ts.subject_id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.is_active));

      const choices: string[] = [];
      for (const s of mapped) {
        if (s.elective_group_code === "SECOND_LANG") continue;
        if (!choices.includes(s.name_ar)) choices.push(s.name_ar);
      }
      if (mapped.some((s) => s.elective_group_code === "SECOND_LANG")) {
        choices.push("اللغة الأجنبية الثانية");
      }

      trackSubjectsMap.set(track.id, { choices });
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Unified Restored Atmospheric Mesh Hero + Glass Header */}
      <div className="ambient-mesh pb-12 sm:pb-16">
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
          ctaHref="/register"
          ctaLabel="حساب جديد"
        />

        <HeroShowcase
          primaryHref={userCtx ? portalHref : "/register"}
          primaryLabel={userCtx ? "دخول البوابة" : "إنشاء حساب"}
        />

        {/* Quick 4-Tile Mobile-First Platform Explorer */}
        <div className="mx-auto mt-7 max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link
              href="/teachers"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-3.5 shadow-xs transition hover:border-[#C98718]/50"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#011738] text-[#F8C647]">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">المعلمون</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">دليل الصفحات</p>
              </div>
            </Link>

            <Link
              href="/lectures"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-3.5 shadow-xs transition hover:border-[#C98718]/50"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#012B65] text-white">
                <PlayCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">المحاضرات</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">شروحات مسجلة</p>
              </div>
            </Link>

            <Link
              href="/booklets"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-3.5 shadow-xs transition hover:border-[#C98718]/50"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#8F5B04] dark:bg-[#E6A82A]/20 dark:text-[#F8C647]">
                <BookText className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">المذكرات</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">ملخصات PDF</p>
              </div>
            </Link>

            <Link
              href="/quizzes"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-3.5 shadow-xs transition hover:border-[#C98718]/50"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">الامتحانات</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">تصحيح فوري</p>
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* Active Schools */}
      <section id="schools-directory" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-5 sm:p-8 hairline-lift">
          <SchoolDirectorySearch
            schools={schools.map((s) => ({
              id: s.id,
              slug: s.slug,
              nameAr: s.name_ar,
              governorate: s.governorate,
              directorate: s.directorate,
              logoUrl: s.logo_url,
              tenantType: s.tenant_type,
            }))}
          />
        </div>
      </section>

      {/* Baccalaureate Tracks (Official 2026/2027 — Pick 1 Track + 1 Specialized Subject) */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              مسارات البكالوريا
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--text-muted)] sm:text-sm">
              المجموع ٤٠٠ درجة: ٣ مواد مشتركة + مادة تخصص واحدة من مسارك.
            </p>
          </div>
          <Badge variant="neutral" size="md" className="self-start sm:self-center">
            الصف الثاني الثانوي · ٢٠٢٦ / ٢٠٢٧
          </Badge>
        </div>

        <MotionStaggerGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tracks.map((track) => {
            const style = getTrackStyle(track.code || track.icon_key);
            const meta = trackSubjectsMap.get(track.id);
            return (
              <MotionStaggerCard key={track.id}>
                <div
                  className="flex h-full select-none flex-col justify-between rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 hairline-lift"
                  style={{ borderTopWidth: "4px", borderTopColor: style.hex }}
                >
                  <div>
                    <TrackArtwork
                      trackCode={track.code}
                      iconKey={track.icon_key}
                      size="lg"
                    />
                    <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
                      {track.name_ar}
                    </h3>
                    {meta && meta.choices.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {meta.choices.map((subj, idx) => (
                          <div key={subj} className="inline-flex items-center gap-1.5">
                            {idx > 0 && (
                              <span className="text-[11px] font-extrabold text-[var(--text-muted)]">
                                أو
                              </span>
                            )}
                            <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
                              {subj}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </MotionStaggerCard>
            );
          })}
        </MotionStaggerGrid>
      </section>

      {/* SEO & GEO Internal Linking Hub for Baccalaureate Resources */}
      {/* K-12 Stages & Dual Secondary Systems (Public Arabic Education Only) */}
      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <div className="rounded-3xl border border-[#C98718]/25 bg-gradient-to-br from-[#011738] via-[#012B65] to-[#023577] p-6 text-white shadow-[0_22px_50px_-20px_rgba(1,23,56,0.5)] sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold text-[#F8C647]">
                التعليم العام العربي ٢٠٢٦ / ٢٠٢٧ · ١٥ صفاً معتمداً
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
                من الأول الابتدائي إلى الثالث الثانوي — منظومة واحدة لمدرستك
              </h2>
            </div>
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F8C647]/40 bg-[#E6A82A]/15 px-3.5 py-2 text-xs font-bold text-[#F8C647] transition hover:bg-[#E6A82A]/25"
            >
              استعراض خريطة المناهج الكاملة &larr;
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {CURRICULUM_STAGES.map((stage) => (
              <div
                key={stage.code}
                className="rounded-2xl border border-white/15 bg-white/8 p-4 backdrop-blur-sm"
              >
                <p className="text-xs font-bold text-[#F8C647]">
                  {stage.decreeCitationAr}
                </p>
                <h3 className="mt-1 text-base font-extrabold text-white">
                  {stage.labelAr}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#E9F1FD]/85">
                  {stage.summaryAr}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {SECONDARY_SYSTEMS.map((sys) => (
              <div
                key={sys.code}
                className="rounded-2xl border border-[#F8C647]/25 bg-[#011738]/65 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#F8C647]">
                    {sys.labelAr}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#E9F1FD]/75">
                    {sys.decreeCitationAr}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#E9F1FD]/85">
                  {sys.summaryAr}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold text-[#012B65] dark:text-[#F8C647]">
                دليل الطالب وولي الأمر • ٢٠٢٦ / ٢٠٢٧
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
                افهم نظام البكالوريا المصرية والثانوية العامة قبل اختيار مسارك
              </h2>
            </div>
            <Link
              href="/baccalaureate"
              className="text-sm font-bold text-[#012B65] hover:underline dark:text-[#F8C647]"
            >
              قراءة الدليل الكامل &larr;
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/baccalaureate"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                توزيع الـ ٤٠٠ درجة
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                ٣ مواد مشتركة + مادة تخصصية واحدة فقط ومقارنة البكالوريا بالثانوية العامة.
              </p>
            </Link>
            <Link
              href="/lectures"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                مكتبة المحاضرات المسجلة
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                تصفح شروحات المواد التخصصية والمشتركة مصنفة حسب المسار الدراسي.
              </p>
            </Link>
            <Link
              href="/faq"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                الأسئلة الشائعة
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                إجابات واضحة عن فرص التحسين في يوليو، الثقافة المالية، وحجز القاعات.
              </p>
            </Link>
            <Link
              href="/guide"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 transition hover:border-[#012B65] dark:hover:border-[#F8C647]"
            >
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                دليل البداية السريعة
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                شرح مبسط من ٣ خطوات للطلاب والمعلمين وأولياء الأمور.
              </p>
            </Link>
          </div>
        </div>
      </section>

      <SupportFooter />
    </div>
  );
}

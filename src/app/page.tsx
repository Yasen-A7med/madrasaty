import Link from "next/link";
import { ArrowLeft, GraduationCap, Users } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { TrackArtwork } from "@/components/brand/TrackIcon";
import { HeroShowcase } from "@/components/landing/HeroShowcase";
import { SchoolDirectorySearch } from "@/components/landing/SchoolDirectorySearch";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  fetchActiveSchools,
  getSchoolCatalogBySlug,
  type SchoolCatalogBundle,
} from "@/infrastructure/supabase/catalog";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { getUserRoleLabel } from "@/lib/formatters";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const env = getPublicEnv();
  const defaultSlug = env.NEXT_PUBLIC_DEFAULT_SCHOOL_SLUG;

  const supabase = await createSupabaseServerClient();
  const [schools, catalog, userCtx] = await Promise.all([
    fetchActiveSchools(supabase).catch(() => []),
    getSchoolCatalogBySlug(defaultSlug).catch(
      (): SchoolCatalogBundle | null => null
    ),
    getCurrentUserContext().catch(() => null),
  ]);

  const primarySchool =
    schools.find((s) => s.slug === defaultSlug) ?? schools[0] ?? null;

  let portalHref = primarySchool ? `/s/${primarySchool.slug}` : "/login";
  if (userCtx) {
    if (userCtx.role === "teacher") portalHref = "/teacher";
    else if (userCtx.role === "school_admin" && userCtx.schoolSlug) {
      portalHref = `/s/${userCtx.schoolSlug}/admin`;
    } else if (userCtx.role === "student" && userCtx.schoolSlug) {
      portalHref = `/s/${userCtx.schoolSlug}/student`;
    } else {
      portalHref = "/settings?setup=1";
    }
  }

  const schoolPortalHref = primarySchool ? `/s/${primarySchool.slug}` : "/login";

  const bacGradeId =
    catalog?.grades.find((g) => g.code === "SEC_2_BACC")?.id ??
    catalog?.grades[0]?.id;

  const tracks = (catalog?.tracks ?? []).filter(
    (t) => !bacGradeId || t.grade_id === bacGradeId
  );

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={[
          { href: "/", label: "الرئيسية", active: true },
          { href: schoolPortalHref, label: "المدرسة" },
          {
            href: primarySchool ? `/s/${primarySchool.slug}/lectures` : "/login",
            label: "المحاضرات",
          },
          { href: "/teacher/login", label: "المعلم" },
        ]}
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

      {/* Clean Minimalist Hero */}
      <section className="ambient-mesh border-b border-[var(--border-hairline)]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
          <MotionReveal className="flex flex-col items-start gap-5 lg:col-span-6">
            <Badge variant="info" size="md">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>الصف الثاني الثانوي · البكالوريا المصرية</span>
            </Badge>

            <h1 className="text-3xl font-extrabold leading-[1.2] text-[#0A1F44] dark:text-white sm:text-4xl lg:text-5xl">
              احجز حصتك المدرسية
              <span className="mt-1 block text-[#2563EB] dark:text-cyan-300">
                في دقائق وبنظام
              </span>
            </h1>

            <p className="max-w-md text-base text-[var(--text-secondary)]">
              مدرجات المدرسة والبث المباشر والمحاضرات المسجلة.
            </p>

            <div className="flex w-full flex-wrap gap-3 pt-1 sm:w-auto">
              <Link
                href={userCtx ? portalHref : "/register"}
                className={buttonVariants({
                  variant: "primary",
                  size: "lg",
                  className: "min-h-[52px] px-7 text-base",
                })}
              >
                <span>{userCtx ? "دخول البوابة" : "إنشاء حساب"}</span>
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <Link
                href="/teacher/login"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "min-h-[52px] bg-[var(--bg-surface)] px-6 text-base",
                })}
              >
                <Users className="h-5 w-5 text-[#2563EB] dark:text-cyan-300" />
                <span>بوابة المعلم</span>
              </Link>
            </div>
          </MotionReveal>

          <div className="lg:col-span-6">
            <HeroShowcase />
          </div>
        </div>
      </section>

      {/* Active Schools */}
      <section
        id="schools-directory"
        className="mx-auto max-w-6xl px-4 py-12 sm:px-6"
      >
        <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/60 p-5 sm:p-8">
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

      {/* Baccalaureate Tracks */}
      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
            مسارات البكالوريا
          </h2>
          <Badge variant="neutral" size="md">
            الصف الثاني الثانوي
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tracks.map((track) => (
            <Link
              key={track.id}
              href={schoolPortalHref}
              className="group block"
            >
              <Card variant="interactive" className="flex h-full items-center gap-3.5 p-4">
                <TrackArtwork trackCode={track.code} size="md" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {track.name_ar}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[#2563EB] dark:text-cyan-300">
                    دخول ←
                  </p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[var(--text-muted)] sm:px-6">
          <span>مُدَرَّج — الصف الثاني الثانوي (البكالوريا المصرية)</span>
          <span>حصص · محاضرات · قاعات</span>
        </div>
      </footer>
    </div>
  );
}

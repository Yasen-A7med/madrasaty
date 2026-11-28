import Link from "next/link";
import { getCurrentUserContext } from "@/application/auth/actions";
import { TrackArtwork } from "@/components/brand/TrackIcon";
import { HeroShowcase } from "@/components/landing/HeroShowcase";
import { SchoolDirectorySearch } from "@/components/landing/SchoolDirectorySearch";
import { TopNavbar } from "@/components/layout/TopNavbar";
import {
  MotionStaggerCard,
  MotionStaggerGrid,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import {
  fetchActiveSchools,
  getSchoolCatalogBySlug,
  type SchoolCatalogBundle,
} from "@/infrastructure/supabase/catalog";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";
import { getTrackStyle } from "@/lib/design-tokens";
import { getPublicEnv } from "@/lib/env";
import { getUserRoleLabel } from "@/lib/formatters";
import { cn } from "@/lib/utils";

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
  const schoolSlug = primarySchool?.slug ?? defaultSlug;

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

  const schoolPortalHref = `/s/${schoolSlug}`;

  const bacGradeId =
    catalog?.grades.find((g) => g.code === "SEC_2_BACC")?.id ??
    catalog?.grades[0]?.id;

  const tracks = (catalog?.tracks ?? []).filter(
    (t) => !bacGradeId || t.grade_id === bacGradeId
  );

  const trackSubjectsMap = new Map<string, { subs: string[]; hasSecondLang: boolean }>();
  if (catalog) {
    for (const track of tracks) {
      const mapped = catalog.trackSubjects
        .filter((ts) => ts.track_id === track.id)
        .map((ts) => catalog.subjects.find((s) => s.id === ts.subject_id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      trackSubjectsMap.set(track.id, {
        subs: mapped.filter((s) => s.subject_type === "track_core").map((s) => s.name_ar),
        hasSecondLang: mapped.some((s) => s.subject_type === "track_elective"),
      });
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Unified Restored Atmospheric Mesh Hero + Glass Header */}
      <div className="ambient-mesh pb-12 sm:pb-16">
        <TopNavbar
          brandHref="/"
          links={[
            { href: "/", label: "الرئيسية", active: true },
            { href: schoolPortalHref, label: "المدرسة" },
            { href: `/s/${schoolSlug}/lectures`, label: "المحاضرات" },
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

        <HeroShowcase
          schoolSlug={schoolSlug}
          primaryHref={userCtx ? portalHref : "/register"}
          primaryLabel={userCtx ? "دخول البوابة" : "إنشاء حساب"}
        />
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

      {/* Baccalaureate Tracks (Restored Clean Border-Top-4 Style + New 3D Assets) */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            مسارات البكالوريا
          </h2>
          <Badge variant="neutral" size="md">
            الصف الثاني الثانوي
          </Badge>
        </div>

        <MotionStaggerGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tracks.map((track) => {
            const style = getTrackStyle(track.code || track.icon_key);
            const meta = trackSubjectsMap.get(track.id);
            return (
              <MotionStaggerCard key={track.id}>
                <Link
                  href={schoolPortalHref}
                  className={cn(
                    "group hover-lift-card flex h-full flex-col justify-between rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 hairline-lift"
                  )}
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
                    {meta && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {meta.subs.map((subj) => (
                          <span
                            key={subj}
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                          >
                            {subj}
                          </span>
                        ))}
                        {meta.hasSecondLang && (
                          <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                            + لغة ثانية
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </Link>
              </MotionStaggerCard>
            );
          })}
        </MotionStaggerGrid>
      </section>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[var(--text-muted)] sm:px-6">
          <span>مُدَرَّج — الصف الثاني الثانوي (البكالوريا المصرية)</span>
          <span>حصص · محاضرات · قاعات</span>
        </div>
      </footer>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookText,
  Building2,
  ClipboardCheck,
  ExternalLink,
  MessageCircle,
  PlayCircle,
} from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { getPublicTeacherProfileAction } from "@/application/teacher-suite/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { CopyProfileUrlButton } from "@/components/teachers/CopyProfileUrlButton";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getOfficialGradeLabelAr } from "@/domain/teacher/catalog";
import { formatArabicNumber } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ teacherCode: string }>;
}): Promise<Metadata> {
  const { teacherCode } = await params;
  const profile = await getPublicTeacherProfileAction(teacherCode);
  if (!profile.found) {
    return { title: "صفحة معلم غير موجودة — منصة مدرستي" };
  }
  return {
    title: `أ/ ${profile.teacher.full_name} (${profile.teacher.specialty_ar}) — منصة مدرستي`,
    description:
      profile.teacher.bio_ar ||
      `المحاضرات والمذكرات والامتحانات التفاعلية للأستاذ ${profile.teacher.full_name} على منصة مدرستي.`,
  };
}

export default async function PublicTeacherProfilePage({
  params,
}: {
  params: Promise<{ teacherCode: string }>;
}) {
  const { teacherCode } = await params;
  const [profile, userCtx] = await Promise.all([
    getPublicTeacherProfileAction(teacherCode),
    getCurrentUserContext().catch(() => null),
  ]);

  if (!profile.found) {
    notFound();
  }

  const { teacher, schools, booklets, quizzes, lectures } = profile;
  const subjects =
    teacher.teaching_subjects.length > 0
      ? teacher.teaching_subjects
      : [teacher.specialty_ar];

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
          "/teachers"
        )}
      />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/teachers"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowRight className="h-4 w-4" />
            <span>كل المعلمين</span>
          </Link>
          <CopyProfileUrlButton teacherCode={teacher.teacher_code} />
        </div>

        {/* Teacher Identity Card */}
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#C98718]/40 bg-[#011738] text-2xl font-extrabold text-[#F8C647]">
                {teacher.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={teacher.avatar_url}
                    alt={teacher.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  teacher.full_name.trim().charAt(0)
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold" size="sm">
                    {teacher.specialty_ar}
                  </Badge>
                  <Badge variant="mono" size="sm">
                    {teacher.teacher_code}
                  </Badge>
                </div>
                <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white">
                  أ/ {teacher.full_name}
                </h1>
                <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)] sm:text-sm">
                  خبرة {formatArabicNumber(teacher.experience_years)} سنوات
                  {teacher.qualifications_ar ? ` · ${teacher.qualifications_ar}` : ""}
                </p>
                {teacher.bio_ar && (
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {teacher.bio_ar}
                  </p>
                )}
              </div>
            </div>

            {teacher.whatsapp_phone && (
              <a
                href={`https://wa.me/2${teacher.whatsapp_phone}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "emerald", size: "md" })}
              >
                <MessageCircle className="h-4 w-4" />
                <span>تواصل واتساب</span>
              </a>
            )}
          </div>

          {/* Subjects & Grades Badges */}
          <div className="mt-5 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">المواد:</span>
              {subjects.map((s) => (
                <Badge key={s} variant="primary" size="sm">
                  {s}
                </Badge>
              ))}
            </div>
            {teacher.teaching_grades.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-[var(--text-muted)]">الصفوف:</span>
                {teacher.teaching_grades.map((g) => (
                  <Badge key={g} variant="neutral" size="sm">
                    {getOfficialGradeLabelAr(g)}
                  </Badge>
                ))}
              </div>
            )}
            {schools.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-[var(--text-muted)]">المدارس:</span>
                {schools.map((sc) => (
                  <Link
                    key={sc.slug}
                    href={`/s/${sc.slug}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:underline dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    <span>{sc.name_ar}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Interactive Quizzes */}
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
            <ClipboardCheck className="h-5 w-5 text-emerald-600" />
            <span>الامتحانات التفاعلية ({formatArabicNumber(quizzes.length)})</span>
          </h2>
          {quizzes.length === 0 ? (
            <Card className="p-5 text-center text-xs text-[var(--text-muted)]">
              لم يضف المعلم امتحانات إلكترونية بعد.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {quizzes.map((qz) => (
                <Card key={qz.id} className="flex flex-col justify-between gap-3 p-5">
                  <div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="primary" size="sm">
                        {qz.subject_name_ar}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {getOfficialGradeLabelAr(qz.grade_code)}
                      </Badge>
                      <Badge variant="mono" size="sm">
                        {formatArabicNumber(qz.questions_count)} سؤال ·{" "}
                        {formatArabicNumber(qz.duration_minutes)} دقيقة
                      </Badge>
                    </div>
                    <h3 className="mt-2.5 text-base font-extrabold">{qz.title_ar}</h3>
                  </div>
                  <Link
                    href={`/quizzes/${qz.id}`}
                    className={buttonVariants({
                      variant: "emerald",
                      size: "sm",
                      fullWidth: true,
                    })}
                  >
                    <span>ابدأ الامتحان الآن</span>
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Study Booklets */}
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
            <BookText className="h-5 w-5 text-[#C98718]" />
            <span>المذكرات والملخصات ({formatArabicNumber(booklets.length)})</span>
          </h2>
          {booklets.length === 0 ? (
            <Card className="p-5 text-center text-xs text-[var(--text-muted)]">
              لا توجد مذكرات مرفوعة حالياً.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {booklets.map((b) => (
                <Card key={b.id} className="flex flex-col justify-between gap-3 p-5">
                  <div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="primary" size="sm">
                        {b.subject_name_ar}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {getOfficialGradeLabelAr(b.grade_code)}
                      </Badge>
                    </div>
                    <h3 className="mt-2.5 text-base font-extrabold">{b.title_ar}</h3>
                    {b.description_ar && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {b.description_ar}
                      </p>
                    )}
                  </div>
                  <a
                    href={b.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      fullWidth: true,
                    })}
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>فتح / تحميل المذكرة</span>
                  </a>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Public Lectures */}
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--text-primary)]">
            <PlayCircle className="h-5 w-5 text-[#012B65] dark:text-[#F8C647]" />
            <span>المحاضرات المتاحة ({formatArabicNumber(lectures.length)})</span>
          </h2>
          {lectures.length === 0 ? (
            <Card className="p-5 text-center text-xs text-[var(--text-muted)]">
              لا توجد محاضرات عامة منشورة حالياً.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {lectures.map((lec) => (
                <Card key={lec.id} className="flex flex-col justify-between gap-3 p-5">
                  <div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="primary" size="sm">
                        {lec.subject_name_ar}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {lec.school_name_ar}
                      </Badge>
                    </div>
                    <h3 className="mt-2.5 text-base font-extrabold">{lec.title_ar}</h3>
                  </div>
                  <Link
                    href="/lectures"
                    className={buttonVariants({
                      variant: "primary",
                      size: "sm",
                      fullWidth: true,
                    })}
                  >
                    <span>الذهاب لمكتبة المحاضرات</span>
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}

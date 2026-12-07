"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  BookText,
  ClipboardCheck,
  GraduationCap,
  Search,
  UserPlus,
  Video,
} from "lucide-react";
import {
  OFFICIAL_GRADE_GROUPS,
  OFFICIAL_TEACHER_SUBJECTS,
  getOfficialGradeShortLabelAr,
} from "@/domain/teacher/catalog";
import type { PublicTeacherDirectoryRpcItem } from "@/infrastructure/supabase/database.types";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface TeachersDirectoryClientProps {
  readonly teachers: readonly PublicTeacherDirectoryRpcItem[];
}

/**
 * Mobile-first Public Teachers Directory (`/teachers`):
 * searchable by teacher name, subject, stage, or grade.
 */
export function TeachersDirectoryClient({
  teachers,
}: TeachersDirectoryClientProps) {
  const [query, setQuery] = React.useState("");
  const [selectedSubject, setSelectedSubject] = React.useState("all");
  const [selectedStage, setSelectedStage] = React.useState<string>("all");

  const filteredTeachers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return teachers.filter((t) => {
      if (selectedSubject !== "all") {
        const hasSubj =
          t.specialty_ar === selectedSubject ||
          t.teaching_subjects.includes(selectedSubject);
        if (!hasSubj) return false;
      }

      if (selectedStage !== "all") {
        const grp = OFFICIAL_GRADE_GROUPS.find((g) => g.key === selectedStage);
        if (grp) {
          const groupCodes = new Set(grp.grades.map((g) => g.code));
          const hasGrade = t.teaching_grades.some((c) => groupCodes.has(c));
          if (!hasGrade) return false;
        }
      }

      if (q) {
        const hay = `${t.full_name} ${t.specialty_ar} ${t.teaching_subjects.join(" ")} ${t.teacher_code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [teachers, query, selectedSubject, selectedStage]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="gold" size="sm">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>التعليم العام العربي · مصر</span>
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white sm:text-3xl">
            دليل المعلمين المعتمدين
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
            اختر معلمك وتصفح محاضراته ومذكراته وامتحاناته التفاعلية.
          </p>
        </div>

        <Link
          href="/teacher/register"
          className={buttonVariants({ variant: "gold", size: "md" })}
        >
          <UserPlus className="h-4 w-4" />
          <span>سجّل كمعلم</span>
        </Link>
      </div>

      {/* Filters Card */}
      <Card className="flex flex-col gap-3.5 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              placeholder="ابحث باسم المعلم أو المادة..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startAdornment={<Search className="h-4 w-4" />}
            />
          </div>

          <select
            aria-label="تصفية حسب المادة"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)]"
          >
            <option value="all">كل المواد الدراسية</option>
            {OFFICIAL_TEACHER_SUBJECTS.map((s) => (
              <option key={s.code} value={s.nameAr}>
                {s.nameAr}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedStage("all")}
            className={cn(
              "min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
              selectedStage === "all"
                ? "border-[#012B65] bg-[#011738] text-[#F8C647]"
                : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
            )}
          >
            كل المراحل
          </button>
          {OFFICIAL_GRADE_GROUPS.map((grp) => (
            <button
              key={grp.key}
              type="button"
              onClick={() => setSelectedStage(grp.key)}
              className={cn(
                "min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                selectedStage === grp.key
                  ? "border-[#012B65] bg-[#011738] text-[#F8C647]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
              )}
            >
              {grp.labelAr}
            </button>
          ))}
        </div>
      </Card>

      {/* Results / Empty State */}
      {filteredTeachers.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center">
          <div className="art-pedestal h-20 w-20 overflow-hidden rounded-2xl p-1">
            <Image
              src="/images/role-teacher-3d.webp"
              alt="دليل المعلمين"
              width={72}
              height={72}
              className="h-full w-full object-contain"
            />
          </div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            {teachers.length === 0
              ? "الدليل جاهز لاستقبال أول المعلمين"
              : "لا يوجد معلم مطابق لهذا البحث"}
          </h2>
          <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            {teachers.length === 0
              ? "إذا كنت معلماً بالتعليم العام العربي، أنشئ حسابك مجاناً وستظهر صفحتك ومذكراتك وامتحاناتك هنا للطلاب."
              : "جرّب إزالة بعض الفلاتر أو البحث باسم مادة أخرى."}
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {teachers.length === 0 ? (
              <Link
                href="/teacher/register"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                <UserPlus className="h-4 w-4" />
                <span>إنشاء حساب معلم</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedSubject("all");
                  setSelectedStage("all");
                }}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                إظهار الكل
              </button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeachers.map((teacher) => {
            const subjects =
              teacher.teaching_subjects.length > 0
                ? teacher.teaching_subjects
                : [teacher.specialty_ar];
            return (
              <Card
                key={teacher.teacher_id}
                variant="interactive"
                className="flex flex-col justify-between gap-4 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#C98718]/30 bg-[#011738] text-base font-extrabold text-[#F8C647]">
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
                        <h2 className="truncate text-base font-extrabold text-[var(--text-primary)]">
                          أ/ {teacher.full_name}
                        </h2>
                        <p className="truncate text-xs font-semibold text-[#012B65] dark:text-[#F8C647]">
                          {teacher.specialty_ar}
                        </p>
                      </div>
                    </div>
                    <Badge variant="mono" size="sm">
                      {teacher.teacher_code}
                    </Badge>
                  </div>

                  {teacher.bio_ar && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {teacher.bio_ar}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {subjects.slice(0, 3).map((subj) => (
                      <Badge key={subj} variant="primary" size="sm">
                        {subj}
                      </Badge>
                    ))}
                    {teacher.teaching_grades.slice(0, 2).map((code) => (
                      <Badge key={code} variant="neutral" size="sm">
                        {getOfficialGradeShortLabelAr(code)}
                      </Badge>
                    ))}
                  </div>

                  <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-2.5 text-center text-[11px] font-bold">
                    <div className="flex flex-col items-center">
                      <Video className="mb-0.5 h-3.5 w-3.5 text-[#012B65] dark:text-[#F8C647]" />
                      <span className="tabular-nums text-[var(--text-primary)]">
                        {formatArabicNumber(teacher.lectures_count)} محاضرات
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <BookText className="mb-0.5 h-3.5 w-3.5 text-[#C98718]" />
                      <span className="tabular-nums text-[var(--text-primary)]">
                        {formatArabicNumber(teacher.booklets_count)} مذكرات
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <ClipboardCheck className="mb-0.5 h-3.5 w-3.5 text-emerald-600" />
                      <span className="tabular-nums text-[var(--text-primary)]">
                        {formatArabicNumber(teacher.quizzes_count)} امتحانات
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  href={`/teachers/${teacher.teacher_code}`}
                  className={buttonVariants({
                    variant: "primary",
                    size: "md",
                    fullWidth: true,
                  })}
                >
                  <span>عرض صفحة المعلم</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

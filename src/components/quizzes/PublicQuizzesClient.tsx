"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, Clock, Search, UserPlus } from "lucide-react";
import {
  OFFICIAL_GRADE_GROUPS,
  OFFICIAL_TEACHER_SUBJECTS,
  getOfficialGradeLabelAr,
} from "@/domain/teacher/catalog";
import type { PublicQuizCatalogRpcItem } from "@/infrastructure/supabase/database.types";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export function PublicQuizzesClient({
  quizzes,
}: {
  readonly quizzes: readonly PublicQuizCatalogRpcItem[];
}) {
  const [query, setQuery] = React.useState("");
  const [selectedStage, setSelectedStage] = React.useState("all");
  const [selectedSubject, setSelectedSubject] = React.useState("all");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return quizzes.filter((qz) => {
      if (selectedSubject !== "all" && qz.subject_name_ar !== selectedSubject) {
        return false;
      }
      if (selectedStage !== "all") {
        const grp = OFFICIAL_GRADE_GROUPS.find((g) => g.key === selectedStage);
        if (grp && !grp.grades.some((g) => g.code === qz.grade_code)) {
          return false;
        }
      }
      if (q) {
        const hay = `${qz.title_ar} ${qz.subject_name_ar} ${qz.teacher_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [quizzes, query, selectedStage, selectedSubject]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="gold" size="sm">
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>الاختبارات التفاعلية</span>
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white sm:text-3xl">
            الامتحانات الإلكترونية والتدريبات
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
            اختبر مستواك بتصحيح فوري وتفسير كل إجابة مع معلمي منصة مدرستي.
          </p>
        </div>

        <Link
          href="/teacher/quizzes"
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <UserPlus className="h-4 w-4" />
          <span>أنشئ امتحاناً (للمعلم)</span>
        </Link>
      </div>

      <Card className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              placeholder="ابحث باسم الامتحان أو المادة أو المعلم..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <select
            aria-label="المادة"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)]"
          >
            <option value="all">كل المواد</option>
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
              "min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-bold",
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
                "min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-bold",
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

      {filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <ClipboardCheck className="h-10 w-10 text-[var(--text-muted)]" />
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            {quizzes.length === 0
              ? "لا توجد امتحانات منشورة بعد"
              : "لا توجد امتحانات مطابقة لبحثك"}
          </h2>
          <p className="max-w-md text-xs text-[var(--text-secondary)]">
            {quizzes.length === 0
              ? "سيظهر هنا كل امتحان تفاعلي يضيفه المعلمون بمجرد نشره."
              : "جرّب البحث بمادة أخرى أو إعادة تعيين الفلاتر."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((qz) => (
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
                    {formatArabicNumber(qz.questions_count)} سؤال
                  </Badge>
                </div>
                <h2 className="mt-2.5 text-base font-extrabold text-[var(--text-primary)]">
                  {qz.title_ar}
                </h2>
                <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>أ/ {qz.teacher_name}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatArabicNumber(qz.duration_minutes)} دقيقة
                  </span>
                </div>
              </div>

              <Link
                href={`/quizzes/${qz.id}`}
                className={buttonVariants({
                  variant: "emerald",
                  size: "md",
                  fullWidth: true,
                })}
              >
                <span>ابدأ الامتحان</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

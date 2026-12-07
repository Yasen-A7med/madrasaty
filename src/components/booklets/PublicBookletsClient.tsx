"use client";

import * as React from "react";
import Link from "next/link";
import { BookText, ExternalLink, Search, UserPlus } from "lucide-react";
import {
  OFFICIAL_GRADE_GROUPS,
  OFFICIAL_TEACHER_SUBJECTS,
  getOfficialGradeLabelAr,
} from "@/domain/teacher/catalog";
import type { PublicBookletCatalogRpcItem } from "@/infrastructure/supabase/database.types";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export function PublicBookletsClient({
  booklets,
}: {
  readonly booklets: readonly PublicBookletCatalogRpcItem[];
}) {
  const [query, setQuery] = React.useState("");
  const [selectedStage, setSelectedStage] = React.useState("all");
  const [selectedSubject, setSelectedSubject] = React.useState("all");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return booklets.filter((b) => {
      if (selectedSubject !== "all" && b.subject_name_ar !== selectedSubject) {
        return false;
      }
      if (selectedStage !== "all") {
        const grp = OFFICIAL_GRADE_GROUPS.find((g) => g.key === selectedStage);
        if (grp && !grp.grades.some((g) => g.code === b.grade_code)) {
          return false;
        }
      }
      if (q) {
        const hay = `${b.title_ar} ${b.subject_name_ar} ${b.teacher_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [booklets, query, selectedStage, selectedSubject]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="gold" size="sm">
            <BookText className="h-3.5 w-3.5" />
            <span>مكتبة المذكرات التعليمية</span>
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white sm:text-3xl">
            المذكرات والملخصات الدراسية
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
            مذكرات وملخصات معلمي منصة مدرستي مصنفة حسب المرحلة والمادة.
          </p>
        </div>

        <Link
          href="/teacher/booklets"
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <UserPlus className="h-4 w-4" />
          <span>رفع مذكرة (للمعلم)</span>
        </Link>
      </div>

      <Card className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              placeholder="ابحث بعنوان المذكرة أو اسم المعلم..."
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
          <BookText className="h-10 w-10 text-[var(--text-muted)]" />
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            {booklets.length === 0
              ? "لا توجد مذكرات منشورة بعد"
              : "لا توجد نتائج مطابقة لبحثك"}
          </h2>
          <p className="max-w-md text-xs text-[var(--text-secondary)]">
            {booklets.length === 0
              ? "عندما ينشر المعلمون مذكراتهم التعليمية ستظهر هنا مصنفة حسب الصف والمادة."
              : "جرّب تغيير المرحلة أو البحث بكلمة أخرى."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => (
            <Card key={b.id} className="flex flex-col justify-between gap-3 p-5">
              <div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="primary" size="sm">
                    {b.subject_name_ar}
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    {getOfficialGradeLabelAr(b.grade_code)}
                  </Badge>
                  {b.pages_count && (
                    <Badge variant="mono" size="sm">
                      {formatArabicNumber(b.pages_count)} صفحة
                    </Badge>
                  )}
                </div>
                <h2 className="mt-2.5 text-base font-extrabold text-[var(--text-primary)]">
                  {b.title_ar}
                </h2>
                {b.teacher_code ? (
                  <Link
                    href={`/teachers/${b.teacher_code}`}
                    className="mt-1 inline-block text-xs font-bold text-[#012B65] hover:underline dark:text-[#F8C647]"
                  >
                    أ/ {b.teacher_name}
                  </Link>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-[var(--text-muted)]">
                    أ/ {b.teacher_name}
                  </p>
                )}
                {b.description_ar && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {b.description_ar}
                  </p>
                )}
              </div>
              <a
                href={b.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({
                  variant: "primary",
                  size: "md",
                  fullWidth: true,
                })}
              >
                <ExternalLink className="h-4 w-4" />
                <span>فتح المذكرة</span>
              </a>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

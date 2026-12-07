"use client";

import * as React from "react";
import {
  Atom,
  BookOpen,
  Briefcase,
  Calculator,
  Check,
  Code2,
  FlaskConical,
  Globe2,
  GraduationCap,
  HeartHandshake,
  Languages,
  Landmark,
  Search,
  Sparkles,
} from "lucide-react";
import {
  OFFICIAL_GRADE_GROUPS,
  OFFICIAL_TEACHER_SUBJECTS,
  type TeacherSubjectCategory,
} from "@/domain/teacher/catalog";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface TeacherSubjectGradePickerProps {
  readonly selectedSubjects: readonly string[];
  readonly selectedGrades: readonly string[];
  readonly onChangeSubjects: (subjects: string[]) => void;
  readonly onChangeGrades: (grades: string[]) => void;
  readonly disabled?: boolean;
  readonly compact?: boolean;
}

function SubjectCategoryIcon({
  code,
  category,
}: {
  readonly code: string;
  readonly category: TeacherSubjectCategory;
}) {
  if (code === "PHYSICS") return <Atom className="h-4 w-4 shrink-0" />;
  if (code === "CHEMISTRY" || code === "SCIENCE" || code === "INTEGRATED_SCIENCE") {
    return <FlaskConical className="h-4 w-4 shrink-0" />;
  }
  if (code === "PROGRAMMING_AI" || code === "ICT") {
    return <Code2 className="h-4 w-4 shrink-0" />;
  }
  if (code === "MATH" || code === "ACCOUNTING" || code === "STATISTICS") {
    return <Calculator className="h-4 w-4 shrink-0" />;
  }
  if (code === "HISTORY" || code === "GEOGRAPHY") {
    return <Landmark className="h-4 w-4 shrink-0" />;
  }
  if (category === "languages") return <Languages className="h-4 w-4 shrink-0" />;
  if (category === "business") return <Briefcase className="h-4 w-4 shrink-0" />;
  if (category === "humanities") return <Globe2 className="h-4 w-4 shrink-0" />;
  if (category === "activities") return <HeartHandshake className="h-4 w-4 shrink-0" />;
  return <BookOpen className="h-4 w-4 shrink-0" />;
}

/**
 * Mobile-first Multi-Subject & Multi-Grade visual picker aligned strictly with
 * Egyptian Public Arabic Education 2026/2027 (no Languages or Al-Azhar tracks).
 */
export function TeacherSubjectGradePicker({
  selectedSubjects,
  selectedGrades,
  onChangeSubjects,
  onChangeGrades,
  disabled = false,
  compact = false,
}: TeacherSubjectGradePickerProps) {
  const [subjectQuery, setSubjectQuery] = React.useState("");
  const [activeStageKey, setActiveStageKey] = React.useState<
    (typeof OFFICIAL_GRADE_GROUPS)[number]["key"]
  >("sec_baccalaureate");

  const filteredSubjects = React.useMemo(() => {
    const q = subjectQuery.trim().toLowerCase();
    if (!q) return OFFICIAL_TEACHER_SUBJECTS;
    return OFFICIAL_TEACHER_SUBJECTS.filter(
      (s) =>
        s.nameAr.toLowerCase().includes(q) ||
        s.shortStageHintAr.toLowerCase().includes(q)
    );
  }, [subjectQuery]);

  const toggleSubject = (nameAr: string) => {
    if (disabled) return;
    if (selectedSubjects.includes(nameAr)) {
      onChangeSubjects(selectedSubjects.filter((s) => s !== nameAr));
      return;
    }
    if (selectedSubjects.length >= 12) return;
    onChangeSubjects([...selectedSubjects, nameAr]);
  };

  const toggleGrade = (code: string) => {
    if (disabled) return;
    if (selectedGrades.includes(code)) {
      onChangeGrades(selectedGrades.filter((g) => g !== code));
      return;
    }
    onChangeGrades([...selectedGrades, code]);
  };

  const activeGroup =
    OFFICIAL_GRADE_GROUPS.find((g) => g.key === activeStageKey) ??
    OFFICIAL_GRADE_GROUPS[0];
  const activeGrades = activeGroup?.grades ?? [];

  const allStageGradesSelected =
    activeGrades.length > 0 &&
    activeGrades.every((g) => selectedGrades.includes(g.code));

  const toggleStageGroupAll = () => {
    if (disabled || !activeGroup) return;
    const groupCodes = activeGrades.map((g) => g.code);
    if (allStageGradesSelected) {
      onChangeGrades(selectedGrades.filter((c) => !groupCodes.includes(c)));
    } else {
      onChangeGrades(Array.from(new Set([...selectedGrades, ...groupCodes])));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Multi-Subject Icon Grid */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--text-primary)]">
            <Sparkles className="h-4 w-4 text-[#C98718] dark:text-[#F8C647]" />
            <span>المواد التي تدرسها</span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              (مادة أو أكثر)
            </span>
          </label>
          <span className="rounded-lg bg-[#012B65]/10 px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#012B65] dark:bg-[#F8C647]/15 dark:text-[#F8C647]">
            المختار: {formatArabicNumber(selectedSubjects.length)}
          </span>
        </div>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute start-3 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={subjectQuery}
            onChange={(e) => setSubjectQuery(e.target.value)}
            disabled={disabled}
            placeholder="ابحث عن المادة (عربي، فيزياء، محاسبة...)"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] ps-9 pe-3 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#012B65] focus:outline-none dark:focus:border-[#F8C647]"
          />
        </div>

        <div
          className={cn(
            "grid grid-cols-2 gap-2 overflow-y-auto pe-0.5 sm:grid-cols-3",
            compact ? "max-h-52" : "max-h-64"
          )}
        >
          {filteredSubjects.map((subj) => {
            const selected = selectedSubjects.includes(subj.nameAr);
            return (
              <button
                key={subj.code}
                type="button"
                disabled={disabled}
                onClick={() => toggleSubject(subj.nameAr)}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start transition-all active:scale-[0.98]",
                  selected
                    ? "border-[#012B65] bg-[#011738] text-white shadow-xs dark:border-[#F8C647] dark:bg-[#023577]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#C98718]/50"
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                      selected
                        ? "bg-[#F8C647]/20 text-[#F8C647]"
                        : "bg-[var(--bg-sunken)] text-[#012B65] dark:text-[#F8C647]"
                    )}
                  >
                    <SubjectCategoryIcon
                      code={subj.code}
                      category={subj.category}
                    />
                  </span>
                  <span className="truncate text-xs font-bold sm:text-[13px]">
                    {subj.nameAr}
                  </span>
                </span>
                {selected && (
                  <Check className="h-4 w-4 shrink-0 text-[#F8C647]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Stage / Multi-Grade Picker */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--text-primary)]">
            <GraduationCap className="h-4 w-4 text-[#012B65] dark:text-[#F8C647]" />
            <span>الصفوف الدراسية</span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              (اختياري · قابل للتعديل)
            </span>
          </label>
          <span className="rounded-lg bg-emerald-500/12 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatArabicNumber(selectedGrades.length)} صفوف
          </span>
        </div>

        {/* 4 Stage Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:grid-cols-4">
          {OFFICIAL_GRADE_GROUPS.map((grp) => {
            const active = grp.key === activeStageKey;
            const grpCount = grp.grades.filter((g) =>
              selectedGrades.includes(g.code)
            ).length;
            return (
              <button
                key={grp.key}
                type="button"
                onClick={() => setActiveStageKey(grp.key)}
                className={cn(
                  "flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors",
                  active
                    ? "bg-[#011738] text-[#F8C647] shadow-xs dark:bg-[#E6A82A] dark:text-[#011738]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-sunken)]"
                )}
              >
                <span>{grp.labelAr}</span>
                {grpCount > 0 && (
                  <span className="rounded-full bg-white/20 px-1.5 text-[10px] tabular-nums">
                    {formatArabicNumber(grpCount)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            اختر صفاً أو أكثر من مرحلة {activeGroup?.labelAr ?? ""}:
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={toggleStageGroupAll}
            className="cursor-pointer text-xs font-bold text-[#012B65] hover:underline dark:text-[#F8C647]"
          >
            {allStageGradesSelected ? "إلغاء تحديد الكل" : "تحديد كل المرحلة"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {activeGrades.map((grade) => {
            const selected = selectedGrades.includes(grade.code);
            return (
              <button
                key={grade.code}
                type="button"
                disabled={disabled}
                onClick={() => toggleGrade(grade.code)}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs font-bold transition-colors active:scale-[0.98]",
                  selected
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-500/50"
                )}
              >
                <span className="truncate">{grade.nameAr}</span>
                {selected && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

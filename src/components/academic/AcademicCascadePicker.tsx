"use client";

import * as React from "react";
import { Check, Languages } from "lucide-react";
import type { K12CatalogGradeItem } from "@/application/account/k12-catalog";
import { CURRICULUM_STAGES, SECONDARY_SYSTEMS } from "@/domain/academic/k12-curriculum";
import type { EducationSystem, StageCode } from "@/domain/academic/schemas";
import { getTrackStyle } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

export interface AcademicCascadeSelection {
  readonly gradeId: string;
  readonly trackId: string;
  readonly selectedElectiveSubjectId: string;
}

export interface AcademicCascadePickerProps {
  readonly grades: readonly K12CatalogGradeItem[];
  readonly selectedGradeId: string;
  readonly selectedTrackId: string;
  readonly selectedElectiveSubjectId: string;
  readonly onChange: (next: AcademicCascadeSelection) => void;
  readonly disabled?: boolean;
  readonly compact?: boolean;
}

/**
 * Cascading RTL Egyptian Public Arabic K-12 Selector:
 * Stage -> [Education System if Secondary] -> Grade -> [Branch/Track if applicable] -> [Elective if SEC_2_BACC]
 */
export function AcademicCascadePicker({
  grades,
  selectedGradeId,
  selectedTrackId,
  selectedElectiveSubjectId,
  onChange,
  disabled = false,
  compact = false,
}: AcademicCascadePickerProps) {
  const activeGrade = React.useMemo(
    () => grades.find((g) => g.id === selectedGradeId) ?? grades[0] ?? null,
    [grades, selectedGradeId]
  );

  const stageCode: StageCode = activeGrade?.stageCode ?? "secondary";
  const educationSystem: EducationSystem =
    activeGrade?.stageCode === "secondary"
      ? (activeGrade.educationSystem ?? "baccalaureate")
      : "general";

  const filteredGrades = React.useMemo(
    () =>
      grades
        .filter((g) => {
          if (g.stageCode !== stageCode) return false;
          if (stageCode === "secondary") {
            return (g.educationSystem ?? "general") === educationSystem;
          }
          return true;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [grades, stageCode, educationSystem]
  );

  const activeTrack = React.useMemo(() => {
    if (!activeGrade) return null;
    return (
      activeGrade.tracks.find((t) => t.id === selectedTrackId) ??
      activeGrade.tracks[0] ??
      null
    );
  }, [activeGrade, selectedTrackId]);

  const resolveDefaultForGrade = (grade: K12CatalogGradeItem): AcademicCascadeSelection => {
    const firstTrack = grade.tracks[0];
    const firstElective = firstTrack?.electives[0]?.id ?? "";
    return {
      gradeId: grade.id,
      trackId: firstTrack?.id ?? "",
      selectedElectiveSubjectId: firstElective,
    };
  };

  const handleStageSelect = (nextStage: StageCode) => {
    const matching = grades.filter((g) => g.stageCode === nextStage);
    const preferred =
      nextStage === "secondary"
        ? (matching.find((g) => g.code === "SEC_2_BACC") ?? matching[0])
        : matching[0];
    if (preferred) {
      onChange(resolveDefaultForGrade(preferred));
    }
  };

  const handleSystemSelect = (nextSystem: EducationSystem) => {
    const matching = grades.filter(
      (g) => g.stageCode === "secondary" && g.educationSystem === nextSystem
    );
    const preferred =
      matching.find((g) => g.code === "SEC_2_BACC" || g.code === "SEC_3_GEN") ??
      matching[0];
    if (preferred) {
      onChange(resolveDefaultForGrade(preferred));
    }
  };

  const handleGradeSelect = (nextGradeId: string) => {
    const g = grades.find((item) => item.id === nextGradeId);
    if (g) {
      onChange(resolveDefaultForGrade(g));
    }
  };

  const handleTrackSelect = (nextTrackId: string) => {
    if (!activeGrade) return;
    const t = activeGrade.tracks.find((item) => item.id === nextTrackId);
    onChange({
      gradeId: activeGrade.id,
      trackId: nextTrackId,
      selectedElectiveSubjectId: t?.electives[0]?.id ?? "",
    });
  };

  const primaryElectives = (activeTrack?.electives ?? []).filter(
    (el) => el.electiveGroupCode !== "SECOND_LANG"
  );
  const secondLangElectives = (activeTrack?.electives ?? []).filter(
    (el) => el.electiveGroupCode === "SECOND_LANG"
  );
  const isSecondLangChosen = secondLangElectives.some(
    (s) => s.id === selectedElectiveSubjectId
  );

  if (!activeGrade) {
    return null;
  }

  return (
    <div className={cn("flex flex-col", compact ? "gap-3" : "gap-4")}>
      {/* 1. Stage Selector */}
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]">
          ١. المرحلة الدراسية
        </span>
        <div className="grid grid-cols-3 gap-2">
          {CURRICULUM_STAGES.map((stage) => {
            const available = grades.some((g) => g.stageCode === stage.code);
            if (!available) return null;
            const active = stageCode === stage.code;
            return (
              <button
                key={stage.code}
                type="button"
                disabled={disabled}
                onClick={() => handleStageSelect(stage.code)}
                className={cn(
                  "min-h-[44px] rounded-xl border px-2.5 py-2 text-center text-xs sm:text-sm font-bold transition-all cursor-pointer",
                  active
                    ? "border-[#012B65] bg-[#011738] text-[#F8C647] shadow-xs dark:border-[#F8C647] dark:bg-[#081E42]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#C98718]"
                )}
              >
                {stage.shortLabelAr}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Secondary Education System Selector (Only for Secondary) */}
      {stageCode === "secondary" && (
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]">
            ٢. النظام التعليمي بالمرحلة الثانوية
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SECONDARY_SYSTEMS.map((sys) => {
              const active = educationSystem === sys.code;
              return (
                <button
                  key={sys.code}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSystemSelect(sys.code)}
                  className={cn(
                    "flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-right text-sm font-bold transition-all cursor-pointer",
                    active
                      ? "border-[#C98718] bg-[#E9F1FD] text-[#011738] ring-2 ring-[#C98718]/25 dark:border-[#F8C647] dark:bg-[#081E42] dark:text-[#F8C647]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#012B65]/40"
                  )}
                >
                  <span>{sys.labelAr}</span>
                  {active && <Check className="h-4 w-4 shrink-0 text-[#C98718] dark:text-[#F8C647]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Grade Selector */}
      <div>
        <label
          htmlFor="k12-grade-select"
          className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]"
        >
          {stageCode === "secondary" ? "٣. الصف الدراسي" : "٢. الصف الدراسي"}
        </label>
        <select
          id="k12-grade-select"
          value={activeGrade.id}
          disabled={disabled}
          onChange={(e) => handleGradeSelect(e.target.value)}
          className="min-h-[48px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)] focus:border-[#012B65] focus:outline-none dark:focus:border-[#F8C647]"
        >
          {filteredGrades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nameAr}
            </option>
          ))}
        </select>
      </div>

      {/* 4. Branch / Track Selector (Only when grade has >1 tracks) */}
      {activeGrade.hasBranchSelection && activeTrack && (
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]">
            {stageCode === "secondary" ? "٤. الشعبة أو المسار التخصصي" : "٣. الشعبة أو المسار"}
          </span>
          <div className={cn("grid grid-cols-1 gap-2", activeGrade.tracks.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {activeGrade.tracks.map((tr) => {
              const active = tr.id === activeTrack.id;
              const style = getTrackStyle(tr.code);
              return (
                <button
                  key={tr.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleTrackSelect(tr.id)}
                  className={cn(
                    "flex min-h-[48px] items-center justify-between gap-2 rounded-xl border p-3 text-right transition-all cursor-pointer",
                    active
                      ? cn("bg-[var(--bg-surface)] font-bold", style.activeBorderClass)
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)]/75 hover:border-[var(--border-strong)]"
                  )}
                >
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    {tr.nameAr}
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-[#012B65] dark:text-[#F8C647]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Single Specialized Elective (Only when track has electives — SEC_2_BACC) */}
      {activeTrack && activeTrack.electives.length > 0 && (
        <div className="rounded-2xl border border-[#C98718]/35 bg-[#E9F1FD]/65 p-3.5 dark:border-[#E6A82A]/35 dark:bg-[#051633]/80">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#011738] dark:text-[#F8C647]">
              المادة التخصصية للمسار
            </span>
            <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#012B65] dark:bg-[#081E42] dark:text-[#F8C647]">
              اختر مادة واحدة فقط
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {primaryElectives.map((subj) => {
              const isSelected = selectedElectiveSubjectId === subj.id;
              return (
                <button
                  key={subj.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      gradeId: activeGrade.id,
                      trackId: activeTrack.id,
                      selectedElectiveSubjectId: subj.id,
                    })
                  }
                  className={cn(
                    "flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-all cursor-pointer",
                    isSelected
                      ? "border-[#012B65] bg-[#011738] text-[#F8C647] shadow-xs dark:border-[#F8C647]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#C98718]"
                  )}
                >
                  <span>{subj.nameAr}</span>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}

            {secondLangElectives.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    gradeId: activeGrade.id,
                    trackId: activeTrack.id,
                    selectedElectiveSubjectId:
                      (isSecondLangChosen
                        ? selectedElectiveSubjectId
                        : secondLangElectives[0]?.id) ?? "",
                  })
                }
                className={cn(
                  "flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-all cursor-pointer",
                  isSecondLangChosen
                    ? "border-[#012B65] bg-[#011738] text-[#F8C647] shadow-xs dark:border-[#F8C647]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#C98718]"
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="h-4 w-4 shrink-0" />
                  <span>اللغة الأجنبية الثانية</span>
                </span>
                {isSecondLangChosen && <Check className="h-4 w-4 shrink-0" />}
              </button>
            )}
          </div>

          {secondLangElectives.length > 0 && isSecondLangChosen && (
            <div className="mt-2.5">
              <label
                htmlFor="k12-second-lang-select"
                className="mb-1 block text-xs font-bold text-[#011738] dark:text-[#F8C647]"
              >
                اختر اللغة الأجنبية الثانية
              </label>
              <select
                id="k12-second-lang-select"
                value={selectedElectiveSubjectId}
                disabled={disabled}
                aria-label="تحديد اللغة الأجنبية الثانية"
                onChange={(e) =>
                  onChange({
                    gradeId: activeGrade.id,
                    trackId: activeTrack.id,
                    selectedElectiveSubjectId: e.target.value,
                  })
                }
                className="min-h-[46px] w-full rounded-xl border border-[#C98718]/45 bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)] focus:border-[#012B65] focus:outline-none dark:border-[#E6A82A]/45"
              >
                {secondLangElectives.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.nameAr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

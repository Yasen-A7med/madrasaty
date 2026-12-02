"use client";

import * as React from "react";
import { BookOpenCheck, CheckCircle2 } from "lucide-react";
import type { AccountSchoolCatalogItem } from "@/application/account/actions";
import { TrackArtwork } from "@/components/brand/TrackIcon";
import { cn } from "@/lib/utils";

export interface TrackSpecializationPickerProps {
  readonly tracks: AccountSchoolCatalogItem["tracks"];
  readonly trackId: string;
  readonly electiveId: string;
  readonly onTrackChange: (nextTrackId: string) => void;
  readonly onElectiveChange: (nextElectiveId: string) => void;
  readonly disabled?: boolean;
  readonly heading?: string;
}

/**
 * Unified 2026/2027 2nd Secondary Baccalaureate Track + Single Specialized Elective Picker:
 * - Student picks 1 of the 4 Baccalaureate tracks.
 * - Then picks ONLY ONE specialized subject (or "اللغة الأجنبية الثانية" -> specific language).
 */
export function TrackSpecializationPicker({
  tracks,
  trackId,
  electiveId,
  onTrackChange,
  onElectiveChange,
  disabled = false,
  heading = "مسار الصف الثاني الثانوي — البكالوريا المصرية",
}: TrackSpecializationPickerProps) {
  const activeTrack = React.useMemo(
    () => tracks.find((t) => t.id === trackId) ?? tracks[0] ?? null,
    [tracks, trackId]
  );

  const nonLangElectives = React.useMemo(
    () =>
      (activeTrack?.electives ?? []).filter(
        (e) => e.electiveGroupCode !== "SECOND_LANG"
      ),
    [activeTrack]
  );

  const langElectives = React.useMemo(
    () =>
      (activeTrack?.electives ?? []).filter(
        (e) => e.electiveGroupCode === "SECOND_LANG"
      ),
    [activeTrack]
  );

  const isSecondLangSelected = React.useMemo(
    () => langElectives.some((e) => e.id === electiveId),
    [electiveId, langElectives]
  );

  if (!activeTrack) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-bold text-[var(--text-primary)]">{heading}</span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {tracks.map((t) => {
            const selected = t.id === activeTrack.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTrackChange(t.id)}
                disabled={disabled}
                className={cn(
                  "flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl border p-3 text-right transition-all",
                  selected
                    ? "border-[#2563EB] bg-[#EEF5FF] ring-2 ring-[#2563EB]/25 dark:border-blue-400 dark:bg-blue-500/18"
                    : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] hover:border-[#2563EB]/45"
                )}
              >
                <TrackArtwork trackCode={t.code} size="sm" />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {t.nameAr}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTrack.electives.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[#2563EB]/25 bg-[#EEF5FF]/55 p-4 dark:border-cyan-500/30 dark:bg-blue-950/25">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#0A1F44] dark:text-cyan-100">
              <BookOpenCheck className="h-4 w-4 text-[#2563EB] dark:text-cyan-300" />
              <span>المادة التخصصية للمسار</span>
            </span>
            <span className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
              اختر مادة واحدة فقط
            </span>
          </div>

          {langElectives.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {nonLangElectives.map((el) => {
                  const chosen = electiveId === el.id;
                  return (
                    <button
                      key={el.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onElectiveChange(el.id)}
                      className={cn(
                        "flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-all",
                        chosen
                          ? "border-[#2563EB] bg-[var(--bg-surface)] text-[#0B63CE] ring-2 ring-[#2563EB]/20 dark:border-cyan-400 dark:text-cyan-200"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)]/75 text-[var(--text-primary)] hover:border-[#2563EB]/40"
                      )}
                    >
                      <span>{el.nameAr}</span>
                      {chosen && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-cyan-300" />}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (!isSecondLangSelected && langElectives[0]) {
                      onElectiveChange(langElectives[0].id);
                    }
                  }}
                  className={cn(
                    "flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-all",
                    isSecondLangSelected
                      ? "border-[#2563EB] bg-[var(--bg-surface)] text-[#0B63CE] ring-2 ring-[#2563EB]/20 dark:border-cyan-400 dark:text-cyan-200"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)]/75 text-[var(--text-primary)] hover:border-[#2563EB]/40"
                  )}
                >
                  <span>اللغة الأجنبية الثانية</span>
                  {isSecondLangSelected && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-cyan-300" />
                  )}
                </button>
              </div>

              {isSecondLangSelected && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="text-xs font-bold text-[var(--text-secondary)]">
                    حدد اللغة الأجنبية الثانية
                  </label>
                  <select
                    value={electiveId}
                    onChange={(e) => onElectiveChange(e.target.value)}
                    disabled={disabled}
                    aria-label="تحديد اللغة الأجنبية الثانية"
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-base font-semibold text-[var(--text-primary)] focus:border-[#2563EB] focus:outline-none"
                  >
                    {langElectives.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activeTrack.electives.map((el) => {
                const chosen = electiveId === el.id;
                return (
                  <button
                    key={el.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onElectiveChange(el.id)}
                    className={cn(
                      "flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-all",
                      chosen
                        ? "border-[#2563EB] bg-[var(--bg-surface)] text-[#0B63CE] ring-2 ring-[#2563EB]/20 dark:border-cyan-400 dark:text-cyan-200"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)]/75 text-[var(--text-primary)] hover:border-[#2563EB]/40"
                    )}
                  >
                    <span>{el.nameAr}</span>
                    {chosen && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-cyan-300" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

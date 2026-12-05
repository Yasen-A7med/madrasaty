"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  Clock,
  Filter,
  GraduationCap,
  Lock,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import {
  getLecturePlaybackAction,
  type GlobalLectureCardItem,
  type GlobalLecturesCatalogData,
  type PlaybackMediaPayload,
} from "@/application/lectures/actions";
import {
  CURRICULUM_STAGES,
  SECONDARY_SYSTEMS,
} from "@/domain/academic/k12-curriculum";
import type { EducationSystem, StageCode } from "@/domain/academic/schemas";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { useToast } from "@/components/ui/Toast";
import {
  getStageStyle,
  getSystemStyle,
  getTrackStyle,
} from "@/lib/design-tokens";
import { formatArabicNumber, formatCairoDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface GlobalLecturesClientProps {
  readonly data: GlobalLecturesCatalogData;
}

export function GlobalLecturesClient({ data }: GlobalLecturesClientProps) {
  const { toast } = useToast();

  const [stageFilter, setStageFilter] = React.useState<"ALL" | StageCode>("ALL");
  const [systemFilter, setSystemFilter] = React.useState<"ALL" | EducationSystem>("ALL");
  const [gradeFilter, setGradeFilter] = React.useState<string>("ALL");
  const [trackFilter, setTrackFilter] = React.useState<string>("ALL");
  const [subjectFilter, setSubjectFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const [loadingId, setLoadingId] = React.useState<string | null>(null);
  const [activeMedia, setActiveMedia] = React.useState<PlaybackMediaPayload | null>(null);

  // Derived grades matching stage + secondary system
  const availableGrades = React.useMemo(() => {
    return data.grades.filter((g) => {
      if (stageFilter !== "ALL" && g.stageCode !== stageFilter) return false;
      if (
        (stageFilter === "secondary" || stageFilter === "ALL") &&
        systemFilter !== "ALL" &&
        g.educationSystem !== systemFilter
      ) {
        return false;
      }
      return true;
    });
  }, [data.grades, stageFilter, systemFilter]);

  // Derived specialized tracks matching selected grade (hide redundant GENERAL pill)
  const availableTracks = React.useMemo(() => {
    const allowedGradeCodes = new Set(availableGrades.map((g) => g.code));
    const seen = new Map<string, { code: string; nameAr: string }>();
    for (const t of data.tracks) {
      if (t.code === "GENERAL") continue;
      if (gradeFilter !== "ALL") {
        if (t.gradeCode !== gradeFilter) continue;
      } else if (!allowedGradeCodes.has(t.gradeCode)) {
        continue;
      }
      if (!seen.has(t.code)) {
        seen.set(t.code, { code: t.code, nameAr: t.nameAr });
      }
    }
    return [...seen.values()];
  }, [data.tracks, availableGrades, gradeFilter]);

  // Derived subjects matching Stage -> System -> Grade -> Track
  const availableSubjects = React.useMemo(() => {
    const seen = new Map<string, { key: string; nameAr: string }>();
    for (const s of data.subjects) {
      if (stageFilter !== "ALL" && s.stageCode !== stageFilter) continue;
      if (systemFilter !== "ALL" && s.educationSystem !== systemFilter) continue;
      if (gradeFilter !== "ALL" && s.gradeCode !== gradeFilter) continue;
      if (
        trackFilter !== "ALL" &&
        !s.isCommonSubject &&
        !s.trackCodes.includes(trackFilter)
      ) {
        continue;
      }
      if (!seen.has(s.key)) {
        seen.set(s.key, { key: s.key, nameAr: s.nameAr });
      }
    }
    return [...seen.values()];
  }, [data.subjects, stageFilter, systemFilter, gradeFilter, trackFilter]);

  const handleStageChange = (next: "ALL" | StageCode) => {
    setStageFilter(next);
    if (next !== "secondary") {
      setSystemFilter("ALL");
    }
    setGradeFilter("ALL");
    setTrackFilter("ALL");
    setSubjectFilter("ALL");
  };

  const handleSystemChange = (next: "ALL" | EducationSystem) => {
    setStageFilter("secondary");
    setSystemFilter(next);
    setGradeFilter("ALL");
    setTrackFilter("ALL");
    setSubjectFilter("ALL");
  };

  const handleGradeChange = (next: string) => {
    setGradeFilter(next);
    setTrackFilter("ALL");
    setSubjectFilter("ALL");
  };

  const handleTrackChange = (next: string) => {
    setTrackFilter(next);
    setSubjectFilter("ALL");
  };

  const resetFilters = () => {
    setStageFilter("ALL");
    setSystemFilter("ALL");
    setGradeFilter("ALL");
    setTrackFilter("ALL");
    setSubjectFilter("ALL");
    setSearchQuery("");
  };

  const filteredLectures = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.lectures.filter((lec) => {
      if (stageFilter !== "ALL" && lec.stageCode !== stageFilter) return false;
      if (systemFilter !== "ALL" && lec.educationSystem !== systemFilter) return false;
      if (gradeFilter !== "ALL" && lec.gradeCode !== gradeFilter) return false;
      if (
        trackFilter !== "ALL" &&
        !lec.isCommonSubject &&
        !lec.trackCodes.includes(trackFilter)
      ) {
        return false;
      }
      if (subjectFilter !== "ALL" && lec.subjectKey !== subjectFilter) return false;

      if (q) {
        const haystack = [
          lec.titleAr,
          lec.descriptionAr ?? "",
          lec.subjectNameAr,
          lec.gradeNameAr,
          lec.schoolNameAr,
          lec.teacherCode,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    data.lectures,
    stageFilter,
    systemFilter,
    gradeFilter,
    trackFilter,
    subjectFilter,
    searchQuery,
  ]);

  const handleWatch = async (lecture: GlobalLectureCardItem) => {
    setLoadingId(lecture.id);
    try {
      const res = await getLecturePlaybackAction({
        schoolSlug: lecture.schoolSlug,
        lectureId: lecture.id,
      });
      if (!res.ok) {
        toast({
          title: "يتطلب صلاحية مشاهدة",
          description: res.error.message,
          variant: "warning",
        });
        return;
      }
      setActiveMedia(res.data);
    } finally {
      setLoadingId(null);
    }
  };

  const hasActiveFilters =
    stageFilter !== "ALL" ||
    systemFilter !== "ALL" ||
    gradeFilter !== "ALL" ||
    trackFilter !== "ALL" ||
    subjectFilter !== "ALL" ||
    searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Navy & Metallic Gold Hero Banner */}
      <MotionReveal className="relative overflow-hidden rounded-[2rem] border border-[#C98718]/35 bg-gradient-to-br from-[#011738] via-[#012B65] to-[#023577] p-6 text-white shadow-[0_24px_56px_-22px_rgba(1,23,56,0.6)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#E6A82A]/15 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <Badge
              variant="gold"
              className="border-[#F8C647]/45 bg-[#E6A82A]/15 text-[#F8C647]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>التعليم العام العربي ٢٠٢٦ / ٢٠٢٧ · جميع المراحل والمدارس</span>
            </Badge>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              مكتبة المحاضرات المسجلة — منصة مدرستي
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#E9F1FD]/85">
              تصفّح المحاضرات المعتمدة حسب المرحلة الدراسية (الابتدائي، الإعدادي، والثانوية العامة أو نظام البكالوريا المصرية) والصف والشعبة والمادة.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-[#F8C647]/25 bg-white/10 px-4 py-3 text-center backdrop-blur-sm">
              <p className="text-[11px] font-semibold text-[#E9F1FD]/75">محاضرات متاحة</p>
              <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#F8C647]">
                {formatArabicNumber(data.lectures.length)}
              </p>
            </div>
            <Link
              href="/curriculum"
              className={buttonVariants({ variant: "gold", size: "md" })}
            >
              <GraduationCap className="h-4 w-4" />
              <span>خريطة المناهج الكاملة</span>
            </Link>
          </div>
        </div>
      </MotionReveal>

      {/* Cascading K-12 Filter Controls */}
      <Card className="rounded-[1.75rem] border border-[var(--border-hairline)] p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
              <Filter className="h-4 w-4 text-[#012B65] dark:text-[#F8C647]" />
              <span>تصفية المحاضرات حسب المنهج المصري</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-full sm:w-72">
                <Input
                  placeholder="ابحث بالعنوان، المادة، الصف، أو المدرسة..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  startAdornment={<Search className="h-4 w-4" />}
                />
              </div>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  إعادة ضبط
                </Button>
              )}
            </div>
          </div>

          {/* Stage Selector Pills */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--text-muted)]">
              ١. المرحلة التعليمية
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleStageChange("ALL")}
                className={cn(
                  "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-bold transition-colors",
                  stageFilter === "ALL"
                    ? "border-[#012B65] bg-[#012B65] text-white dark:border-[#F8C647] dark:bg-[#F8C647] dark:text-[#011738]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#012B65]/40"
                )}
              >
                كل المراحل
              </button>
              {CURRICULUM_STAGES.map((stage) => {
                const active = stageFilter === stage.code;
                return (
                  <button
                    key={stage.code}
                    type="button"
                    onClick={() => handleStageChange(stage.code)}
                    className={cn(
                      "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-bold transition-colors",
                      active
                        ? "border-[#012B65] bg-[#012B65] text-white dark:border-[#F8C647] dark:bg-[#F8C647] dark:text-[#011738]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#012B65]/40"
                    )}
                  >
                    {stage.labelAr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Secondary System Pills (when Secondary selected) */}
          {stageFilter === "secondary" && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                ٢. النظام التعليمي الثانوي
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleSystemChange("ALL")}
                  className={cn(
                    "min-h-[36px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                    systemFilter === "ALL"
                      ? "border-[#C98718] bg-[#C98718] text-[#011738]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                  )}
                >
                  النظامين معاً
                </button>
                {SECONDARY_SYSTEMS.map((sys) => {
                  const active = systemFilter === sys.code;
                  return (
                    <button
                      key={sys.code}
                      type="button"
                      onClick={() => handleSystemChange(sys.code)}
                      className={cn(
                        "min-h-[36px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                        active
                          ? "border-[#C98718] bg-[#C98718] text-[#011738]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#C98718]/50"
                      )}
                    >
                      {sys.labelAr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grade Pills */}
          {availableGrades.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                الصف الدراسي
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleGradeChange("ALL")}
                  className={cn(
                    "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                    gradeFilter === "ALL"
                      ? "border-[#011738] bg-[#011738] text-white dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-100"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                  )}
                >
                  جميع الصفوف
                </button>
                {availableGrades.map((grade) => {
                  const active = gradeFilter === grade.code;
                  return (
                    <button
                      key={grade.code}
                      type="button"
                      onClick={() => handleGradeChange(grade.code)}
                      className={cn(
                        "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                        active
                          ? "border-[#011738] bg-[#011738] text-white dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-100"
                          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#012B65]/40"
                      )}
                    >
                      {grade.nameAr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Track / Specialization Pills (only when specialized branches exist) */}
          {availableTracks.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                الشعبة / المسار التخصصي
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleTrackChange("ALL")}
                  className={cn(
                    "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                    trackFilter === "ALL"
                      ? "border-[#012B65] bg-[#E9F1FD] text-[#011738] dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                  )}
                >
                  كل الشعب والمسارات
                </button>
                {availableTracks.map((track) => {
                  const style = getTrackStyle(track.code);
                  const active = trackFilter === track.code;
                  return (
                    <button
                      key={track.code}
                      type="button"
                      onClick={() => handleTrackChange(track.code)}
                      className={cn(
                        "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                        active
                          ? style.badgeClass
                          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                      )}
                    >
                      {track.nameAr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subject Filter Pills */}
          {availableSubjects.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                المادة الدراسية
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSubjectFilter("ALL")}
                  className={cn(
                    "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                    subjectFilter === "ALL"
                      ? "border-[#012B65] bg-[#012B65] text-white dark:border-[#F8C647] dark:bg-[#F8C647] dark:text-[#011738]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                  )}
                >
                  جميع المواد ({formatArabicNumber(availableSubjects.length)})
                </button>
                {availableSubjects.map((sub) => {
                  const active = subjectFilter === sub.key;
                  return (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => setSubjectFilter(sub.key)}
                      className={cn(
                        "min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors",
                        active
                          ? "border-[#012B65] bg-[#012B65] text-white dark:border-[#F8C647] dark:bg-[#F8C647] dark:text-[#011738]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)] hover:border-[#012B65]/40"
                      )}
                    >
                      {sub.nameAr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
        <span>
          عرض{" "}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {formatArabicNumber(filteredLectures.length)}
          </strong>{" "}
          من أصل{" "}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {formatArabicNumber(data.lectures.length)}
          </strong>{" "}
          محاضرة
        </span>
      </div>

      {/* Lectures Grid */}
      {filteredLectures.length === 0 ? (
        <Card className="rounded-[2rem] p-10 text-center">
          <Video className="mx-auto h-10 w-10 text-[#012B65] dark:text-[#F8C647]" />
          <h2 className="mt-3 text-lg font-extrabold text-[var(--text-primary)]">
            لا توجد محاضرات مطابقة للتصفية الحالية
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            جرّب تغيير المرحلة أو الصف أو إعادة ضبط الفلاتر لعرض جميع المحاضرات المتاحة.
          </p>
          {hasActiveFilters && (
            <div className="mt-4">
              <Button type="button" variant="primary" onClick={resetFilters}>
                عرض كل المحاضرات
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredLectures.map((lecture) => {
            const stageStyle = getStageStyle(lecture.stageCode);
            const systemStyle = getSystemStyle(lecture.educationSystem);
            const visibleTrackCodes = lecture.trackCodes.filter((c) => c !== "GENERAL");

            return (
              <Card
                key={lecture.id}
                className="flex flex-col justify-between rounded-[1.75rem] border border-[var(--border-hairline)] p-5 hairline-lift"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold",
                        stageStyle.badgeClass
                      )}
                    >
                      {lecture.gradeNameAr}
                    </span>
                    {systemStyle && (
                      <span
                        className={cn(
                          "inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold",
                          systemStyle.badgeClass
                        )}
                      >
                        {lecture.educationSystem === "baccalaureate"
                          ? "بكالوريا"
                          : "ثانوية عامة"}
                      </span>
                    )}
                    <Badge variant="mono" size="sm">
                      {lecture.subjectNameAr}
                    </Badge>
                    <Badge
                      variant={lecture.visibility === "public" ? "success" : "gold"}
                      size="sm"
                    >
                      {lecture.visibility === "public" ? (
                        <>
                          <Users className="h-3 w-3" />
                          <span>عامة للجميع</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>للحاضرين فقط</span>
                        </>
                      )}
                    </Badge>
                  </div>

                  {visibleTrackCodes.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {visibleTrackCodes.map((code) => {
                        const tStyle = getTrackStyle(code);
                        return (
                          <span
                            key={code}
                            className={cn(
                              "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                              tStyle.badgeClass
                            )}
                          >
                            {tStyle.shortLabelAr}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <h2 className="mt-3 text-base font-extrabold leading-snug text-[var(--text-primary)]">
                    {lecture.titleAr}
                  </h2>

                  {lecture.descriptionAr && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {lecture.descriptionAr}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <Link
                      href={`/s/${lecture.schoolSlug}/lectures`}
                      className="inline-flex items-center gap-1 font-bold text-[#012B65] hover:underline dark:text-[#F8C647]"
                    >
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{lecture.schoolNameAr}</span>
                    </Link>

                    <div className="flex items-center gap-2 tabular-nums">
                      {lecture.durationMinutes && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatArabicNumber(lecture.durationMinutes)} د
                        </span>
                      )}
                      <span>{formatCairoDate(lecture.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{lecture.teacherCode}</span>
                    </span>
                    <span className="shrink-0 font-semibold">{lecture.providerLabelAr}</span>
                  </div>

                  {lecture.canWatch ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      loading={loadingId === lecture.id}
                      onClick={() => handleWatch(lecture)}
                      leftIcon={<Play className="h-4 w-4" />}
                      className="w-full"
                    >
                      مشاهدة المحاضرة
                    </Button>
                  ) : lecture.requiresLoginToCheck ? (
                    <Link
                      href="/login"
                      className={buttonVariants({
                        variant: "outline",
                        size: "md",
                        className: "w-full",
                      })}
                    >
                      <Lock className="h-4 w-4" />
                      <span>{lecture.accessReasonAr}</span>
                    </Link>
                  ) : (
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-3 py-2 text-center text-xs font-semibold text-[var(--text-muted)]">
                      {lecture.accessReasonAr}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Playback Modal */}
      <Dialog
        open={Boolean(activeMedia)}
        onOpenChange={(open) => {
          if (!open) setActiveMedia(null);
        }}
      >
        <DialogContent className="max-w-4xl">
          {activeMedia && (
            <>
              <DialogHeader>
                <DialogTitle>{activeMedia.titleAr}</DialogTitle>
              </DialogHeader>
              <div className="mt-2 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-black">
                {activeMedia.kind === "video" ? (
                  <video
                    src={activeMedia.src}
                    controls
                    autoPlay
                    className="aspect-video w-full"
                  />
                ) : (
                  <iframe
                    src={activeMedia.src}
                    title={activeMedia.titleAr}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="aspect-video w-full border-0"
                  />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

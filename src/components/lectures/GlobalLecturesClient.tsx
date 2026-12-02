"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  PlayCircle,
  Search,
  UserCheck,
  Video,
} from "lucide-react";
import {
  getLecturePlaybackAction,
  type GlobalLectureCardItem,
  type GlobalLecturesCatalogData,
  type PlaybackMediaPayload,
} from "@/application/lectures/actions";

const LectureVideoPlayer = dynamic(
  () =>
    import("@/components/lectures/LectureVideoPlayer").then(
      (m) => m.LectureVideoPlayer
    ),
  { ssr: false }
);
import {
  AnimatedFilterTabs,
  MotionReveal,
  MotionStaggerCard,
  MotionStaggerGrid,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { formatArabicNumber, formatCairoDate } from "@/lib/formatters";
import { LECTURE_VISIBILITY_META } from "@/lib/lecture-media";
import { cn } from "@/lib/utils";

export interface GlobalLecturesClientProps {
  readonly data: GlobalLecturesCatalogData;
}

/**
 * Unified cross-school recorded lectures catalog (/lectures):
 * displays all active schools' published lectures with Track + Subject filters and search.
 */
export function GlobalLecturesClient({ data }: GlobalLecturesClientProps) {
  const { toast } = useToast();
  const [selectedTrack, setSelectedTrack] = React.useState<string>("all");
  const [selectedSubject, setSelectedSubject] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [loadingId, setLoadingId] = React.useState<string | null>(null);
  const [activePlayback, setActivePlayback] = React.useState<{
    readonly lecture: GlobalLectureCardItem;
    readonly media: PlaybackMediaPayload;
  } | null>(null);

  const trackOptions = React.useMemo(
    () => [
      { id: "all", label: `كل المسارات (${formatArabicNumber(data.lectures.length)})` },
      ...data.tracks.map((t) => ({ id: t.code, label: t.nameAr })),
    ],
    [data.lectures.length, data.tracks]
  );

  const subjectOptions = React.useMemo(() => {
    if (selectedTrack === "all") {
      return [{ id: "all", label: "كل المواد" }];
    }
    const filteredSubjects = data.subjects.filter((s) =>
      s.trackCodes.includes(selectedTrack)
    );
    return [
      { id: "all", label: "كل المواد" },
      ...filteredSubjects.map((s) => ({ id: s.key, label: s.nameAr })),
    ];
  }, [data.subjects, selectedTrack]);

  const handleTrackChange = (nextTrack: string) => {
    setSelectedTrack(nextTrack);
    if (nextTrack === "all") {
      setSelectedSubject("all");
      return;
    }
    if (
      selectedSubject !== "all" &&
      !data.subjects.some(
        (s) => s.key === selectedSubject && s.trackCodes.includes(nextTrack)
      )
    ) {
      setSelectedSubject("all");
    }
  };

  const visibleLectures = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.lectures.filter((l) => {
      if (selectedTrack !== "all" && !l.trackCodes.includes(selectedTrack)) {
        return false;
      }
      if (selectedSubject !== "all" && l.subjectKey !== selectedSubject) {
        return false;
      }
      if (q) {
        return (
          l.titleAr.toLowerCase().includes(q) ||
          l.schoolNameAr.toLowerCase().includes(q) ||
          l.subjectNameAr.toLowerCase().includes(q) ||
          l.teacherCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data.lectures, searchQuery, selectedSubject, selectedTrack]);

  const handleWatch = async (lecture: GlobalLectureCardItem) => {
    setLoadingId(lecture.id);
    try {
      const res = await getLecturePlaybackAction({
        schoolSlug: lecture.schoolSlug,
        lectureId: lecture.id,
      });

      if (!res.ok) {
        toast({
          title: "تعذر فتح المحاضرة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      setActivePlayback({ lecture, media: res.data });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Executive Header Banner */}
      <MotionReveal className="rounded-[2rem] bg-[#0A1F44] p-6 sm:p-8 text-white shadow-[0_22px_50px_-18px_rgba(10,31,68,0.45)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Badge
              variant="mono"
              className="border-cyan-400/35 bg-cyan-400/15 text-cyan-200"
            >
              الصف الثاني الثانوي · جميع المدارس المعتمدة
            </Badge>
            <h1 className="mt-2.5 text-2xl font-extrabold text-white sm:text-3xl">
              مكتبة المحاضرات المسجلة
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              تصفح المحاضرات المتاحة من كل المدارس وصنّفها حسب المسار والمادة.
            </p>
          </div>

          <div className="w-full lg:max-w-xs">
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان أو المدرسة أو المادة..."
              aria-label="ابحث في المحاضرات"
              startAdornment={<Search className="h-4 w-4 text-slate-400" />}
              className="border-white/20 bg-white/10 text-white placeholder:text-slate-300 focus:border-cyan-300"
            />
          </div>
        </div>
      </MotionReveal>

      {/* Track + Subject Dual Filter Bar */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
        {trackOptions.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--text-muted)]">
              التصفية حسب المسار
            </span>
            <AnimatedFilterTabs
              layoutId="global-lectures-track-filter"
              ariaLabel="تصفية المحاضرات حسب المسار"
              options={trackOptions}
              value={selectedTrack}
              onChange={handleTrackChange}
            />
          </div>
        )}

        {selectedTrack !== "all" && subjectOptions.length > 1 && (
          <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3">
            <span className="text-xs font-bold text-[var(--text-muted)]">
              التصفية حسب المادة
            </span>
            <AnimatedFilterTabs
              layoutId="global-lectures-subject-filter"
              ariaLabel="تصفية المحاضرات حسب المادة"
              options={subjectOptions}
              value={selectedSubject}
              onChange={setSelectedSubject}
            />
          </div>
        )}
      </div>

      {/* Results Grid */}
      {visibleLectures.length === 0 ? (
        <Card className="rounded-3xl p-10 text-center">
          <Video className="mx-auto h-10 w-10 text-[#2563EB] dark:text-cyan-400" />
          <h2 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
            لا توجد محاضرات مطابقة حالياً
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            جرّب اختيار مسار أو مادة أخرى لإظهار محاضرات إضافية.
          </p>
        </Card>
      ) : (
        <MotionStaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleLectures.map((lecture) => {
            const meta = LECTURE_VISIBILITY_META[lecture.visibility];
            const isPublic = lecture.visibility === "public";

            return (
              <MotionStaggerCard
                key={lecture.id}
                className="hover-lift-card group flex flex-col justify-between overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hairline-lift"
              >
                <div>
                  <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br from-[#0A1F44] via-[#132E5C] to-[#1E3A8A] p-4 text-white">
                    <div className="relative z-10 flex w-full items-start justify-between gap-2 self-start">
                      <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-xs">
                        {lecture.subjectNameAr}
                      </span>

                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold backdrop-blur-xs",
                          meta.badgeClass
                        )}
                      >
                        {isPublic ? (
                          <Globe className="h-3.5 w-3.5" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                        <span>{meta.shortLabelAr}</span>
                      </span>
                    </div>

                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-cyan-300/40 bg-white/10 text-cyan-200 shadow-lg backdrop-blur-md transition-transform duration-200 group-hover:scale-110">
                        {lecture.canWatch ? (
                          <PlayCircle className="h-6 w-6" />
                        ) : (
                          <Lock className="h-5 w-5 text-amber-300" />
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 pb-3">
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                        <Building2 className="h-3 w-3 text-[#2563EB] dark:text-cyan-300" />
                        {lecture.schoolNameAr}
                      </span>
                      {lecture.isCommonSubject ? (
                        <span className="rounded-lg bg-cyan-50 px-2 py-0.5 text-[11px] font-bold text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-200">
                          مادة مشتركة
                        </span>
                      ) : (
                        lecture.trackNamesAr.slice(0, 2).map((tr) => (
                          <span
                            key={tr}
                            className="rounded-lg bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#0B63CE] dark:bg-blue-500/15 dark:text-blue-200"
                          >
                            {tr}
                          </span>
                        ))
                      )}
                    </div>

                    <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                      {lecture.titleAr}
                    </h2>

                    {lecture.descriptionAr && (
                      <p className="mt-1 line-clamp-2 text-sm text-[var(--text-secondary)]">
                        {lecture.descriptionAr}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                      <span>{lecture.teacherCode}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {lecture.durationMinutes
                          ? `${formatArabicNumber(lecture.durationMinutes)} دقيقة`
                          : formatCairoDate(lecture.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#2563EB] dark:text-cyan-300">
                        <Video className="h-3.5 w-3.5" />
                        {lecture.providerLabelAr}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 border-t border-[var(--border-hairline)] px-5 py-4">
                  <div
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                      lecture.canWatch
                        ? "bg-emerald-50/90 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
                        : "bg-amber-50/90 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                    )}
                  >
                    {lecture.canWatch ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0" />
                    )}
                    <span>{lecture.accessReasonAr}</span>
                  </div>

                  {lecture.canWatch ? (
                    <Button
                      variant={isPublic ? "emerald" : "primary"}
                      size="md"
                      fullWidth
                      loading={loadingId === lecture.id}
                      onClick={() => handleWatch(lecture)}
                      leftIcon={<PlayCircle className="h-5 w-5" />}
                    >
                      تشغيل المحاضرة
                    </Button>
                  ) : lecture.requiresLoginToCheck ? (
                    <Link
                      href="/login"
                      className={buttonVariants({
                        variant: "outline",
                        size: "md",
                        fullWidth: true,
                      })}
                    >
                      تسجيل الدخول للتحقق
                    </Link>
                  ) : null}
                </div>
              </MotionStaggerCard>
            );
          })}
        </MotionStaggerGrid>
      )}

      {/* Playback Modal */}
      <Dialog
        open={Boolean(activePlayback)}
        onOpenChange={(open) => {
          if (!open) setActivePlayback(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          {activePlayback && (
            <>
              <DialogHeader>
                <DialogTitle>{activePlayback.lecture.titleAr}</DialogTitle>
                <DialogDescription>
                  {activePlayback.lecture.schoolNameAr} ·{" "}
                  {activePlayback.lecture.subjectNameAr} ·{" "}
                  {activePlayback.lecture.teacherCode}
                </DialogDescription>
              </DialogHeader>
              <LectureVideoPlayer media={activePlayback.media} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

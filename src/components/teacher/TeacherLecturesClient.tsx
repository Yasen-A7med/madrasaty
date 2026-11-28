"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  KeyRound,
  Link2,
  Lock,
  Pencil,
  PlayCircle,
  Trash2,
  UserCheck,
  Video,
} from "lucide-react";
import {
  deleteLectureAction,
  getLecturePlaybackAction,
  publishLectureAction,
  updateLectureAccessAction,
  type PlaybackMediaPayload,
  type TeacherLectureRecord,
  type TeacherLecturesWorkspaceData,
} from "@/application/lectures/actions";
import { LectureVideoPlayer } from "@/components/lectures/LectureVideoPlayer";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input, SelectInput } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import type { LectureVisibility } from "@/infrastructure/supabase/database.types";
import { formatArabicNumber, formatCairoDate } from "@/lib/formatters";
import {
  formatLectureDurationAr,
  LECTURE_VISIBILITY_META,
  resolveExternalVideoEmbed,
} from "@/lib/lecture-media";
import { cn } from "@/lib/utils";

const VISIBILITY_CHOICES: readonly {
  readonly value: LectureVisibility;
  readonly title: string;
  readonly hint: string;
  readonly icon: typeof Globe;
  readonly activeClass: string;
}[] = [
  {
    value: "public",
    title: "عامة للجميع",
    hint: "تظهر بمكتبة المدرسة مباشرةً",
    icon: Globe,
    activeClass:
      "border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-100",
  },
  {
    value: "attendees_only",
    title: "للحاضرين فقط",
    hint: "تفتح لمن سُجّل حضوره بالحصة",
    icon: UserCheck,
    activeClass:
      "border-[#22D3EE] bg-cyan-50/70 text-[#0A1F44] ring-2 ring-[#22D3EE]/35 shadow-[0_10px_28px_-10px_rgba(34,211,238,0.45)] dark:bg-cyan-500/15 dark:text-cyan-100",
  },
  {
    value: "secret",
    title: "سرية بكلمة مرور",
    hint: "برابط مشاركة خاص وكلمة مرور",
    icon: Lock,
    activeClass:
      "border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-100",
  },
];

export interface TeacherLecturesClientProps {
  readonly data: TeacherLecturesWorkspaceData;
}

/**
 * Link-only Recorded Lectures Management Studio for teachers.
 * Supports YouTube, Google Drive, Vimeo, Dailymotion, Loom, Bunny & direct HTTPS streams.
 */
export function TeacherLecturesClient({ data }: TeacherLecturesClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [lectures, setLectures] = React.useState<readonly TeacherLectureRecord[]>(
    data.lectures
  );

  // Form states (Link-Only Mode — zero file upload or price fields)
  const [externalUrl, setExternalUrl] = React.useState("");
  const [titleAr, setTitleAr] = React.useState("");
  const [descriptionAr, setDescriptionAr] = React.useState("");
  const [subjectId, setSubjectId] = React.useState(data.subjects[0]?.id ?? "");
  const [sessionId, setSessionId] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("");
  const [visibility, setVisibility] = React.useState<LectureVisibility>("public");
  const [secretPassword, setSecretPassword] = React.useState("");
  const [publishing, setPublishing] = React.useState(false);

  // Live link detection & inline preview toggle
  const resolvedPreview = React.useMemo(
    () => resolveExternalVideoEmbed(externalUrl),
    [externalUrl]
  );

  // List states & dialogs
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = React.useState<PlaybackMediaPayload | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<TeacherLectureRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Edit modal states
  const [editTarget, setEditTarget] = React.useState<TeacherLectureRecord | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editUrl, setEditUrl] = React.useState("");
  const [editVisibility, setEditVisibility] = React.useState<LectureVisibility>("public");
  const [editSessionId, setEditSessionId] = React.useState("");
  const [editNewSecretPassword, setEditNewSecretPassword] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [prevDataLectures, setPrevDataLectures] = React.useState(data.lectures);
  if (data.lectures !== prevDataLectures) {
    setPrevDataLectures(data.lectures);
    setLectures(data.lectures);
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) {
      toast({
        title: "اختر المادة الدراسية",
        description: "يجب تحديد المادة قبل نشر المحاضرة.",
        variant: "error",
      });
      return;
    }

    if (!resolvedPreview) {
      toast({
        title: "رابط الفيديو غير مدعوم أو غير صالح",
        description:
          "أدخل رابط HTTPS صالحاً من YouTube أو Google Drive أو Vimeo أو Dailymotion أو Loom أو ملف MP4 مباشر.",
        variant: "error",
      });
      return;
    }

    setPublishing(true);
    try {
      const parsedDuration =
        durationMinutes.trim().length > 0
          ? Number.parseInt(durationMinutes.trim(), 10)
          : null;

      const res = await publishLectureAction({
        schoolSlug: data.schoolSlug,
        subjectId,
        sessionId: sessionId || null,
        titleAr,
        descriptionAr: descriptionAr.trim() || undefined,
        visibility,
        externalVideoUrl: externalUrl.trim(),
        durationMinutes: Number.isFinite(parsedDuration) ? parsedDuration : null,
        secretPassword: visibility === "secret" ? secretPassword : undefined,
      });

      if (!res.ok) {
        toast({
          title: "تعذر نشر المحاضرة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      const subj = data.subjects.find((s) => s.id === subjectId);
      const sess = data.sessions.find((s) => s.id === sessionId);
      const created: TeacherLectureRecord = {
        id: res.data.lectureId,
        titleAr: titleAr.trim(),
        descriptionAr: descriptionAr.trim() || null,
        visibility,
        subjectId,
        subjectNameAr: subj?.nameAr ?? "المادة",
        sessionId: sessionId || null,
        sessionTitleAr: sess?.titleAr ?? null,
        shareToken: res.data.shareToken,
        durationMinutes: Number.isFinite(parsedDuration) ? parsedDuration : null,
        externalVideoUrl: externalUrl.trim(),
        providerLabelAr: res.data.providerLabelAr,
        isPublished: true,
        createdAt: new Date().toISOString(),
      };

      setLectures((prev) => [created, ...prev]);
      setExternalUrl("");
      setTitleAr("");
      setDescriptionAr("");
      setDurationMinutes("");
      setSecretPassword("");
      setSessionId("");

      toast({
        title: "تم نشر المحاضرة بنجاح ✓",
        description: `${resolvedPreview.providerLabelAr} — جاهزة للطلاب حسب الصلاحية المحددة.`,
        variant: "success",
      });
      router.refresh();
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyLink = async (lecture: TeacherLectureRecord) => {
    const shareUrl =
      lecture.visibility === "secret"
        ? `${window.location.origin}/s/${data.schoolSlug}/lectures/${lecture.shareToken}`
        : `${window.location.origin}/s/${data.schoolSlug}/lectures`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(lecture.id);
      toast({
        title:
          lecture.visibility === "secret"
            ? "تم نسخ الرابط السري للمحاضرة"
            : "تم نسخ رابط مكتبة المحاضرات",
        description: shareUrl,
        variant: "success",
      });
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast({
        title: "الرابط جاهز للنسخ",
        description: shareUrl,
        variant: "info",
      });
    }
  };

  const handlePreviewLecture = async (lecture: TeacherLectureRecord) => {
    setLoadingPreviewId(lecture.id);
    try {
      const res = await getLecturePlaybackAction({
        schoolSlug: data.schoolSlug,
        lectureId: lecture.id,
      });
      if (!res.ok) {
        toast({
          title: "تعذر فتح المعاينة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }
      setPreviewMedia(res.data);
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const openEditDialog = (lecture: TeacherLectureRecord) => {
    setEditTarget(lecture);
    setEditTitle(lecture.titleAr);
    setEditDescription(lecture.descriptionAr ?? "");
    setEditUrl(lecture.externalVideoUrl ?? "");
    setEditVisibility(lecture.visibility);
    setEditSessionId(lecture.sessionId ?? "");
    setEditNewSecretPassword("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;

    const trimmedUrl = editUrl.trim();
    const resolved = resolveExternalVideoEmbed(trimmedUrl);
    if (!resolved) {
      toast({
        title: "رابط الفيديو غير مدعوم",
        description: "يرجى إدخال رابط HTTPS صالح من المنصات المعتمدة.",
        variant: "error",
      });
      return;
    }

    setSavingEdit(true);
    try {
      const res = await updateLectureAccessAction({
        schoolSlug: data.schoolSlug,
        lectureId: editTarget.id,
        titleAr: editTitle,
        descriptionAr: editDescription.trim() || undefined,
        visibility: editVisibility,
        sessionId: editSessionId || null,
        externalVideoUrl: trimmedUrl,
        isPublished: true,
        newSecretPassword:
          editVisibility === "secret" && editNewSecretPassword.trim().length > 0
            ? editNewSecretPassword
            : undefined,
      });

      if (!res.ok) {
        toast({
          title: "تعذر حفظ التعديلات",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      const sess = data.sessions.find((s) => s.id === editSessionId);
      setLectures((prev) =>
        prev.map((item) =>
          item.id === editTarget.id
            ? {
                ...item,
                titleAr: editTitle.trim(),
                descriptionAr: editDescription.trim() || null,
                externalVideoUrl: trimmedUrl,
                providerLabelAr: resolved.providerLabelAr,
                visibility: editVisibility,
                sessionId: editSessionId || null,
                sessionTitleAr: sess?.titleAr ?? null,
              }
            : item
        )
      );
      setEditTarget(null);
      toast({
        title: "تم تحديث المحاضرة ✓",
        variant: "success",
      });
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteLectureAction({
        schoolSlug: data.schoolSlug,
        lectureId: deleteTarget.id,
      });
      if (!res.ok) {
        toast({
          title: "تعذر حذف المحاضرة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }
      setLectures((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast({
        title: "تم حذف المحاضرة ✓",
        variant: "success",
      });
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Studio Publish Card — Link-Only Mode */}
      <MotionReveal>
        <Card className="rounded-[2rem] hairline-lift">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-2xl font-extrabold">
                <Video className="h-6 w-6 text-[#2563EB] dark:text-cyan-300" />
                <span>نشر محاضرة مسجلة</span>
              </CardTitle>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                بنظام الروابط الذكية المضمّنة — الصق رابط YouTube أو Google Drive أو Vimeo أو Loom وسيتعرّف النظام عليه تلقائياً.
              </p>
            </div>
            <Badge variant="primary" size="md">
              {formatArabicNumber(lectures.length)} محاضرة منشورة
            </Badge>
          </CardHeader>

          <CardContent>
            <form onSubmit={handlePublish} className="flex flex-col gap-5">
              {/* External Video Link Input + Live Auto-Detection */}
              <div className="flex flex-col gap-2">
                <Input
                  label="رابط المحاضرة (YouTube / Google Drive / Vimeo / Dailymotion / Loom)"
                  type="url"
                  required
                  dir="ltr"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  startAdornment={<Link2 className="h-4 w-4" />}
                />

                {externalUrl.trim().length > 0 && (
                  <div
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold",
                      resolvedPreview
                        ? "border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-200"
                        : "border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200"
                    )}
                  >
                    {resolvedPreview ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                        <span>
                          تم التعرف على المنصة تلقائياً: {resolvedPreview.providerLabelAr}
                        </span>
                      </>
                    ) : (
                      <span>
                        أدخل رابط HTTPS صحيح من YouTube أو Google Drive أو Vimeo أو Dailymotion أو Loom أو ملف .mp4 مباشر.
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="عنوان المحاضرة"
                  required
                  placeholder="مثال: حل امتحانات الوحدة الثانية"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  containerClassName="lg:col-span-2"
                />

                <SelectInput
                  label="المادة"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr}
                    </option>
                  ))}
                </SelectInput>

                <Input
                  label="المدة بالدقائق (اختياري)"
                  type="number"
                  min={1}
                  max={600}
                  dir="ltr"
                  placeholder="45"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  startAdornment={<Clock className="h-4 w-4" />}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Input
                  label="وصف مختصر (اختياري)"
                  placeholder="ملخص النقاط المشروحة في المحاضرة..."
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                />

                <SelectInput
                  label="ربط بحصة مجدولة (اختياري)"
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                >
                  <option value="">بدون ربط بحصة محددة</option>
                  {data.sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subjectNameAr} — {s.titleAr}
                    </option>
                  ))}
                </SelectInput>
              </div>

              {/* 3-Tier Visibility Selector Pills */}
              <div className="flex flex-col gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  صلاحية المشاهدة
                </span>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {VISIBILITY_CHOICES.map((opt) => {
                    const Icon = opt.icon;
                    const active = visibility === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setVisibility(opt.value)}
                        className={cn(
                          "flex min-h-[76px] items-center gap-3 rounded-2xl border p-4 text-start transition-all cursor-pointer",
                          active
                            ? opt.activeClass
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                        )}
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        <div>
                          <p className="text-sm font-extrabold">{opt.title}</p>
                          <p className="mt-0.5 text-xs opacity-80">{opt.hint}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibility === "secret" && (
                <div className="rounded-2xl border border-amber-300/60 bg-amber-50/50 p-4 dark:border-amber-500/35 dark:bg-amber-500/10">
                  <Input
                    label="كلمة مرور المحاضرة السرية"
                    type="password"
                    required
                    minLength={4}
                    maxLength={100}
                    dir="ltr"
                    placeholder="اكتب كلمة مرور من ٤ أحرف على الأقل..."
                    value={secretPassword}
                    onChange={(e) => setSecretPassword(e.target.value)}
                    startAdornment={<KeyRound className="h-4 w-4" />}
                    hint="لن تظهر المحاضرة في مكتبة المدرسة العامة ولن تفتح إلا برابطها وكلمة المرور."
                  />
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={publishing}
                >
                  نشر المحاضرة الآن
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </MotionReveal>

      {/* Published Lectures List */}
      <Card className="rounded-[2rem] hairline-lift">
        <CardHeader>
          <CardTitle className="text-xl font-extrabold">
            سجل المحاضرات المنشورة ({formatArabicNumber(lectures.length)})
          </CardTitle>
        </CardHeader>

        <CardContent className="p-0">
          {lectures.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              لم تنشر أي محاضرات مسجلة بعد.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {lectures.map((lecture) => {
                const meta = LECTURE_VISIBILITY_META[lecture.visibility];
                const isCopied = copiedId === lecture.id;
                return (
                  <div
                    key={lecture.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="neutral">{lecture.subjectNameAr}</Badge>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                            meta.badgeClass
                          )}
                        >
                          {meta.shortLabelAr}
                        </span>
                        <Badge variant="info">{lecture.providerLabelAr}</Badge>
                        {!lecture.isPublished && (
                          <Badge variant="warning">غير منشورة</Badge>
                        )}
                      </div>

                      <h3 className="mt-1.5 text-base font-extrabold text-[var(--text-primary)]">
                        {lecture.titleAr}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatCairoDate(lecture.createdAt)}
                        </span>
                        {lecture.durationMinutes && (
                          <span>· {formatLectureDurationAr(lecture.durationMinutes)}</span>
                        )}
                        {lecture.sessionTitleAr && (
                          <span>· مرتبطة بـ: {lecture.sessionTitleAr}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyLink(lecture)}
                        leftIcon={
                          isCopied ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )
                        }
                      >
                        {lecture.visibility === "secret"
                          ? "نسخ الرابط السري"
                          : "نسخ الرابط"}
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        loading={loadingPreviewId === lecture.id}
                        onClick={() => handlePreviewLecture(lecture)}
                        leftIcon={<PlayCircle className="h-4 w-4" />}
                      >
                        معاينة
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDialog(lecture)}
                        leftIcon={<Pencil className="h-4 w-4" />}
                      >
                        تعديل
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteTarget(lecture)}
                        leftIcon={<Trash2 className="h-4 w-4 text-red-500" />}
                      >
                        حذف
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preview Playback Dialog */}
      <Dialog
        open={previewMedia !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewMedia(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewMedia?.titleAr}</DialogTitle>
            <DialogDescription>معاينة البث المضمّن للمحاضرة</DialogDescription>
          </DialogHeader>
          {previewMedia && <LectureVideoPlayer media={previewMedia} />}
        </DialogContent>
      </Dialog>

      {/* Edit Lecture Dialog */}
      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>تعديل بيانات المحاضرة</DialogTitle>
            <DialogDescription>
              يمكنك تحديث الرابط أو العنوان أو صلاحية المشاهدة في أي وقت.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
            <Input
              label="عنوان المحاضرة"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />

            <Input
              label="رابط الفيديو الخارجي (HTTPS)"
              type="url"
              required
              dir="ltr"
              value={editUrl}
              onChange={(e) => setEditUrl(e.target.value)}
            />

            <Input
              label="وصف مختصر"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />

            <SelectInput
              label="صلاحية المشاهدة"
              value={editVisibility}
              onChange={(e) =>
                setEditVisibility(e.target.value as LectureVisibility)
              }
            >
              <option value="public">عامة للجميع</option>
              <option value="attendees_only">للحاضرين فقط</option>
              <option value="secret">سرية بكلمة مرور</option>
            </SelectInput>

            {editVisibility === "secret" && (
              <Input
                label="كلمة مرور جديدة (اتركه فارغاً للإبقاء على الحالية)"
                type="password"
                minLength={4}
                dir="ltr"
                value={editNewSecretPassword}
                onChange={(e) => setEditNewSecretPassword(e.target.value)}
              />
            )}

            <SelectInput
              label="الحصة المرتبطة"
              value={editSessionId}
              onChange={(e) => setEditSessionId(e.target.value)}
            >
              <option value="">بدون ربط بحصة محددة</option>
              {data.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subjectNameAr} — {s.titleAr}
                </option>
              ))}
            </SelectInput>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                disabled={savingEdit}
              >
                إلغاء
              </Button>
              <Button type="submit" variant="primary" loading={savingEdit}>
                حفظ التعديلات
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تأكيد حذف المحاضرة</DialogTitle>
            <DialogDescription>
              هل أنت متأكد من حذف «{deleteTarget?.titleAr}»؟ لن يتمكن الطلاب من مشاهدتها بعد الحذف.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              تراجع
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              onClick={handleConfirmDelete}
            >
              نعم، احذف المحاضرة
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

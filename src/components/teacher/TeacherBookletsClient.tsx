"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookText,
  ExternalLink,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createTeacherBookletAction,
  deleteTeacherBookletAction,
  type TeacherBookletsWorkspaceData,
} from "@/application/teacher-suite/actions";
import { OFFICIAL_K12_CURRICULUM } from "@/domain/academic/k12-curriculum";
import {
  getOfficialGradeLabelAr,
  OFFICIAL_TEACHER_SUBJECTS,
} from "@/domain/teacher/catalog";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { formatArabicNumber, formatCairoDate } from "@/lib/formatters";

export interface TeacherBookletsClientProps {
  readonly data: TeacherBookletsWorkspaceData;
}

/**
 * Teacher Study Booklets / Notes manager (`/teacher/booklets`):
 * publish PDF / Google Drive study booklets for any official Egyptian K-12 grade.
 */
export function TeacherBookletsClient({ data }: TeacherBookletsClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const subjectOptions = React.useMemo(() => {
    const names = new Set<string>(data.teachingSubjects);
    for (const s of OFFICIAL_TEACHER_SUBJECTS) names.add(s.nameAr);
    return Array.from(names);
  }, [data.teachingSubjects]);

  const [titleAr, setTitleAr] = React.useState("");
  const [subjectNameAr, setSubjectNameAr] = React.useState(
    data.teachingSubjects[0] ?? data.defaultSubjectAr ?? "اللغة العربية"
  );
  const [gradeCode, setGradeCode] = React.useState(
    data.teachingGrades[0] ?? "SEC_2_BACC"
  );
  const [fileUrl, setFileUrl] = React.useState("");
  const [pagesCount, setPagesCount] = React.useState("");
  const [descriptionAr, setDescriptionAr] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createTeacherBookletAction({
        titleAr,
        subjectNameAr,
        gradeCode,
        fileUrl,
        pagesCount: pagesCount.trim() ? Number(pagesCount) : null,
        descriptionAr: descriptionAr.trim() || null,
      });

      if (!res.ok) {
        toast({
          title: "تعذر نشر المذكرة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      toast({ title: "تم نشر المذكرة للطلاب ✓", variant: "success" });
      setTitleAr("");
      setFileUrl("");
      setPagesCount("");
      setDescriptionAr("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (bookletId: string) => {
    setDeletingId(bookletId);
    try {
      const res = await deleteTeacherBookletAction(bookletId);
      if (!res.ok) {
        toast({
          title: "تعذر حذف المذكرة",
          description: res.error.message,
          variant: "error",
        });
        return;
      }
      toast({ title: "تم حذف المذكرة", variant: "success" });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="gold" size="sm">
            مكتبة المذكرات التعليمية
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white">
            مذكراتي وملخصاتي ({formatArabicNumber(data.booklets.length)})
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            أضف رابط مذكرة PDF أو Google Drive لتظهر فوراً في صفحتك العامة ومكتبة الطلاب.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {data.teacherCode && (
            <Link
              href={`/teachers/${data.teacherCode}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLink className="h-4 w-4" />
              <span>صفحتي العامة</span>
            </Link>
          )}
          <Link
            href="/teacher"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowRight className="h-4 w-4" />
            <span>بوابة المعلم</span>
          </Link>
        </div>
      </div>

      {/* Add New Booklet Card */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-[var(--text-primary)]">
          <Plus className="h-5 w-5 text-[#C98718] dark:text-[#F8C647]" />
          <span>إضافة مذكرة جديدة</span>
        </h2>

        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="عنوان المذكرة"
            required
            placeholder="مثال: ملخص الفصل الأول — الفيزياء"
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            disabled={saving}
          />

          <Input
            label="رابط الملف (PDF / Google Drive)"
            type="url"
            dir="ltr"
            required
            placeholder="https://drive.google.com/..."
            value={fileUrl}
            onChange={(e) => setFileUrl(e.target.value)}
            disabled={saving}
          />

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-[var(--text-primary)]">
              الصف الدراسي
            </label>
            <select
              value={gradeCode}
              onChange={(e) => setGradeCode(e.target.value)}
              disabled={saving}
              className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)] focus:border-[#012B65] focus:outline-none"
            >
              {OFFICIAL_K12_CURRICULUM.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.nameAr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-[var(--text-primary)]">
              المادة الدراسية
            </label>
            <select
              value={subjectNameAr}
              onChange={(e) => setSubjectNameAr(e.target.value)}
              disabled={saving}
              className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)] focus:border-[#012B65] focus:outline-none"
            >
              {subjectOptions.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="عدد الصفحات (اختياري)"
            type="number"
            dir="ltr"
            min={1}
            max={2000}
            placeholder="24"
            value={pagesCount}
            onChange={(e) => setPagesCount(e.target.value)}
            disabled={saving}
          />

          <Input
            label="وصف مختصر (اختياري)"
            placeholder="تشمل تدريبات مجاب عنها..."
            value={descriptionAr}
            onChange={(e) => setDescriptionAr(e.target.value)}
            disabled={saving}
          />

          <div className="flex justify-end sm:col-span-2">
            <Button
              type="submit"
              variant="gold"
              size="lg"
              loading={saving}
              leftIcon={<BookText className="h-5 w-5" />}
            >
              نشر المذكرة الآن
            </Button>
          </div>
        </form>
      </Card>

      {/* Booklets List */}
      {data.booklets.length === 0 ? (
        <Card className="p-8 text-center">
          <BookText className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-extrabold text-[var(--text-primary)]">
            لم تضف مذكرات بعد
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            انشر أول مذكرة بالأعلى لتظهر فوراً للطلاب في صفحتك العامة.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {data.booklets.map((b) => (
            <Card key={b.id} className="flex flex-col justify-between gap-3 p-5">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="primary" size="sm">
                    {b.subjectNameAr}
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    {getOfficialGradeLabelAr(b.gradeCode)}
                  </Badge>
                  {b.pagesCount && (
                    <Badge variant="mono" size="sm">
                      {formatArabicNumber(b.pagesCount)} صفحة
                    </Badge>
                  )}
                </div>
                <h3 className="mt-2.5 text-base font-extrabold text-[var(--text-primary)]">
                  {b.titleAr}
                </h3>
                {b.descriptionAr && (
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {b.descriptionAr}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                  نُشرت في {formatCairoDate(b.createdAt)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                <a
                  href={b.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>فتح المذكرة</span>
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={deletingId === b.id}
                  onClick={() => handleDelete(b.id)}
                  leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
                >
                  حذف
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

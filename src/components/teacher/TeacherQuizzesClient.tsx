"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createTeacherQuizAction,
  deleteTeacherQuizAction,
  type TeacherQuizzesWorkspaceData,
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
import { cn } from "@/lib/utils";

interface DraftQuestion {
  questionAr: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationAr: string;
}

function makeEmptyQuestion(): DraftQuestion {
  return {
    questionAr: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanationAr: "",
  };
}

export interface TeacherQuizzesClientProps {
  readonly data: TeacherQuizzesWorkspaceData;
}

/**
 * Interactive MCQ Quiz Builder & Results Tracker (`/teacher/quizzes`).
 */
export function TeacherQuizzesClient({ data }: TeacherQuizzesClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const subjectOptions = React.useMemo(() => {
    const names = new Set<string>(data.teachingSubjects);
    for (const s of OFFICIAL_TEACHER_SUBJECTS) names.add(s.nameAr);
    return Array.from(names);
  }, [data.teachingSubjects]);

  const [titleAr, setTitleAr] = React.useState("");
  const [gradeCode, setGradeCode] = React.useState(
    data.teachingGrades[0] ?? "SEC_2_BACC"
  );
  const [subjectNameAr, setSubjectNameAr] = React.useState(
    data.teachingSubjects[0] ?? data.defaultSubjectAr ?? "اللغة العربية"
  );
  const [durationMinutes, setDurationMinutes] = React.useState("15");
  const [passPercent, setPassPercent] = React.useState("50");
  const [questions, setQuestions] = React.useState<DraftQuestion[]>([
    makeEmptyQuestion(),
  ]);
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const updateQuestion = (
    idx: number,
    updater: (q: DraftQuestion) => DraftQuestion
  ) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? updater(q) : q)));
  };

  const handleCreateQuiz = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formatted = questions.map((q) => {
      const filledWithIdx = q.options
        .map((opt, origIdx) => ({ opt: opt.trim(), origIdx }))
        .filter((x) => x.opt.length > 0);
      const mappedCorrectIdx = filledWithIdx.findIndex(
        (x) => x.origIdx === q.correctIndex
      );
      return {
        questionAr: q.questionAr.trim(),
        optionsAr: filledWithIdx.map((x) => x.opt),
        correctOptionIndex: mappedCorrectIdx >= 0 ? mappedCorrectIdx : 0,
        explanationAr: q.explanationAr.trim() || null,
      };
    });

    setSaving(true);
    try {
      const res = await createTeacherQuizAction({
        titleAr,
        gradeCode,
        subjectNameAr,
        durationMinutes: Number(durationMinutes) || 15,
        passPercent: Number(passPercent) || 50,
        questions: formatted,
      });

      if (!res.ok) {
        toast({
          title: "تعذر حفظ الامتحان",
          description: res.error.message,
          variant: "error",
        });
        return;
      }

      toast({ title: "تم نشر الامتحان التفاعلي ✓", variant: "success" });
      setTitleAr("");
      setQuestions([makeEmptyQuestion()]);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    setDeletingId(quizId);
    try {
      const res = await deleteTeacherQuizAction(quizId);
      if (!res.ok) {
        toast({
          title: "تعذر الحذف",
          description: res.error.message,
          variant: "error",
        });
        return;
      }
      toast({ title: "تم حذف الامتحان", variant: "success" });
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
            بنك الاختبارات التفاعلية
          </Badge>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white">
            الامتحانات الإلكترونية ({formatArabicNumber(data.quizzes.length)})
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            أنشئ امتحان اختيار من متعدد بتصحيح تلقائي على الخادم وتابع درجات طلابك.
          </p>
        </div>

        <Link
          href="/teacher"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowRight className="h-4 w-4" />
          <span>بوابة المعلم</span>
        </Link>
      </div>

      {/* Quiz Builder Form */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-[var(--text-primary)]">
          <Plus className="h-5 w-5 text-[#C98718] dark:text-[#F8C647]" />
          <span>إنشاء امتحان جديد</span>
        </h2>

        <form onSubmit={handleCreateQuiz} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Input
              label="عنوان الامتحان"
              required
              placeholder="مثال: اختبار تقييم على الوحدة الأولى"
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
              disabled={saving}
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-[var(--text-primary)]">
                المادة الدراسية
              </label>
              <select
                value={subjectNameAr}
                onChange={(e) => setSubjectNameAr(e.target.value)}
                disabled={saving}
                className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)]"
              >
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-[var(--text-primary)]">
                الصف الدراسي
              </label>
              <select
                value={gradeCode}
                onChange={(e) => setGradeCode(e.target.value)}
                disabled={saving}
                className="min-h-[46px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-base font-semibold text-[var(--text-primary)]"
              >
                {OFFICIAL_K12_CURRICULUM.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="المدة (دقيقة)"
                type="number"
                dir="ltr"
                min={2}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                disabled={saving}
              />
              <Input
                label="درجة النجاح ٪"
                type="number"
                dir="ltr"
                min={10}
                max={100}
                value={passPercent}
                onChange={(e) => setPassPercent(e.target.value)}
                disabled={saving}
              />
            </div>
          </div>

          {/* Questions List */}
          <div className="flex flex-col gap-3">
            {questions.map((q, qIdx) => (
              <div
                key={qIdx}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#012B65] dark:text-[#F8C647]">
                    السؤال {formatArabicNumber(qIdx + 1)}
                  </span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                      }
                      className="cursor-pointer text-xs font-bold text-red-600 hover:underline"
                    >
                      حذف السؤال
                    </button>
                  )}
                </div>

                <Input
                  label="نص السؤال"
                  required
                  placeholder="اكتب السؤال هنا..."
                  value={q.questionAr}
                  onChange={(e) =>
                    updateQuestion(qIdx, (cur) => ({
                      ...cur,
                      questionAr: e.target.value,
                    }))
                  }
                  disabled={saving}
                />

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctIndex === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border p-2 transition-colors",
                          isCorrect
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, (cur) => ({
                              ...cur,
                              correctIndex: optIdx,
                            }))
                          }
                          title="تحديد كإجابة صحيحة"
                          className={cn(
                            "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border text-xs font-extrabold",
                            isCorrect
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-muted)]"
                          )}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            formatArabicNumber(optIdx + 1)
                          )}
                        </button>
                        <input
                          type="text"
                          required={optIdx < 2}
                          placeholder={
                            optIdx < 2
                              ? `الاختيار ${formatArabicNumber(optIdx + 1)} *`
                              : `الاختيار ${formatArabicNumber(optIdx + 1)} (اختياري)`
                          }
                          value={opt}
                          onChange={(e) =>
                            updateQuestion(qIdx, (cur) => {
                              const nextOpts: [string, string, string, string] = [
                                ...cur.options,
                              ];
                              nextOpts[optIdx] = e.target.value;
                              return { ...cur, options: nextOpts };
                            })
                          }
                          disabled={saving}
                          className="min-h-[40px] w-full bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2.5">
                  <Input
                    label="تفسير الإجابة بعد التسليم (اختياري)"
                    placeholder="لماذا هذه الإجابة صحيحة؟"
                    value={q.explanationAr}
                    onChange={(e) =>
                      updateQuestion(qIdx, (cur) => ({
                        ...cur,
                        explanationAr: e.target.value,
                      }))
                    }
                    disabled={saving}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={saving || questions.length >= 40}
              onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion()])}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              إضافة سؤال آخر
            </Button>

            <Button
              type="submit"
              variant="emerald"
              size="lg"
              loading={saving}
              leftIcon={<ClipboardCheck className="h-5 w-5" />}
            >
              نشر الامتحان ({formatArabicNumber(questions.length)} أسئلة)
            </Button>
          </div>
        </form>
      </Card>

      {/* Published Quizzes List */}
      {data.quizzes.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            الامتحانات المنشورة
          </h2>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {data.quizzes.map((qz) => (
              <Card key={qz.id} className="flex flex-col justify-between gap-3 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="primary" size="sm">
                      {qz.subjectNameAr}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      {getOfficialGradeLabelAr(qz.gradeCode)}
                    </Badge>
                    <Badge variant="mono" size="sm">
                      {formatArabicNumber(qz.questionsCount)} سؤال ·{" "}
                      {formatArabicNumber(qz.durationMinutes)} د
                    </Badge>
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold text-[var(--text-primary)]">
                    {qz.titleAr}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    التسليمات: {formatArabicNumber(qz.stats.attemptsCount)} · متوسط
                    الدرجة: {formatArabicNumber(qz.stats.averagePercent)}٪ · نسبة النجاح:{" "}
                    {formatArabicNumber(qz.stats.passRatePercent)}٪
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <Link
                    href={`/quizzes/${qz.id}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>معاينة الامتحان</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={deletingId === qz.id}
                    onClick={() => handleDeleteQuiz(qz.id)}
                    leftIcon={<Trash2 className="h-4 w-4 text-red-600" />}
                  >
                    حذف
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Recent Student Attempts */}
      {data.recentAttempts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            أحدث نتائج الطلاب
          </h2>
          <Card className="divide-y divide-[var(--border-hairline)] overflow-hidden">
            {data.recentAttempts.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs sm:text-sm"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[var(--text-primary)]">
                    {att.student_name}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {att.quiz_title_ar} · {formatCairoDate(att.submitted_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={att.passed ? "success" : "danger"} size="sm">
                    {formatArabicNumber(att.score)} /{" "}
                    {formatArabicNumber(att.total_questions)} (
                    {formatArabicNumber(Number(att.percentage))}٪)
                  </Badge>
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

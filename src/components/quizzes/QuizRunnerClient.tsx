"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  LogIn,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import { submitQuizAttemptAction } from "@/application/teacher-suite/actions";
import { getOfficialGradeLabelAr } from "@/domain/teacher/catalog";
import type {
  QuizQuestionsForStudentRpcResult,
  SubmitQuizAttemptRpcResult,
} from "@/infrastructure/supabase/database.types";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

type LoadedQuizData = Extract<QuizQuestionsForStudentRpcResult, { found: true }>;
type QuizSuccessResult = Extract<SubmitQuizAttemptRpcResult, { ok: true }>;

export interface QuizRunnerClientProps {
  readonly data: LoadedQuizData;
  readonly isAuthenticated: boolean;
}

/**
 * Interactive mobile-first MCQ exam runner (`/quizzes/[quizId]`):
 * countdown timer, high-contrast option targets, server-side auto-grading & explanation review.
 */
export function QuizRunnerClient({
  data,
  isAuthenticated,
}: QuizRunnerClientProps) {
  const { toast } = useToast();
  const { quiz, questions } = data;

  const [answers, setAnswers] = React.useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = React.useState(quiz.duration_minutes * 60);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<QuizSuccessResult | null>(null);

  React.useEffect(() => {
    if (result || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result, secondsLeft]);

  const answeredCount = Object.keys(answers).length;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const handleSubmit = async (e?: React.FormEvent<HTMLFormElement>) => {
    if (e) e.preventDefault();
    if (!isAuthenticated) {
      toast({
        title: "سجّل الدخول أولاً لتسليم الامتحان وحفظ درجتك",
        variant: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitQuizAttemptAction({
        quizId: quiz.id,
        answers,
      });
      if (!res.ok) {
        toast({
          title: "تعذر تسليم الامتحان",
          description: res.error.message,
          variant: "error",
        });
        return;
      }
      setResult(res.data);
      toast({
        title: res.data.passed ? "أحسنت! تم اجتياز الامتحان ✓" : "تم حفظ نتيجتك",
        variant: res.data.passed ? "success" : "info",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setAnswers({});
    setResult(null);
    setSecondsLeft(quiz.duration_minutes * 60);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/quizzes"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowRight className="h-4 w-4" />
          <span>كل الامتحانات</span>
        </Link>

        {!result && (
          <Badge variant={secondsLeft < 60 ? "danger" : "gold"} size="md">
            <Clock className="h-4 w-4" />
            <span dir="ltr" className="tabular-nums">
              {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </span>
          </Badge>
        )}
      </div>

      {/* Quiz Header */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="primary" size="sm">
            {quiz.subject_name_ar}
          </Badge>
          <Badge variant="neutral" size="sm">
            {getOfficialGradeLabelAr(quiz.grade_code)}
          </Badge>
          <Badge variant="mono" size="sm">
            {formatArabicNumber(questions.length)} أسئلة · النجاح{" "}
            {formatArabicNumber(quiz.pass_percent)}٪
          </Badge>
        </div>
        <h1 className="mt-2.5 text-xl font-extrabold text-[#011738] dark:text-white sm:text-2xl">
          {quiz.title_ar}
        </h1>
        <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
          إعداد: أ/ {quiz.teacher_name}
        </p>
      </Card>

      {!isAuthenticated && !result && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C98718]/40 bg-[#E9F1FD] px-4 py-3 text-xs font-bold text-[#011738] dark:border-[#E6A82A]/40 dark:bg-[#081E42] dark:text-[#F8C647]">
          <span>يمكنك استعراض الأسئلة الآن — سجّل الدخول لتسليم الامتحان وظهور درجتك فوراً.</span>
          <Link
            href={`/login?next=${encodeURIComponent(`/quizzes/${quiz.id}`)}`}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            <LogIn className="h-4 w-4" />
            <span>دخول</span>
          </Link>
        </div>
      )}

      {/* Result Banner + Answer Review */}
      {result ? (
        <div className="flex flex-col gap-4">
          <Card
            className={cn(
              "border-t-4 p-6 text-center",
              result.passed ? "border-t-emerald-500" : "border-t-amber-500"
            )}
          >
            <Award
              className={cn(
                "mx-auto h-12 w-12",
                result.passed ? "text-emerald-600" : "text-amber-600"
              )}
            />
            <h2 className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              {result.passed ? "مبروك! نجحت في الامتحان" : "تم تسليم الامتحان"}
            </h2>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-[#012B65] dark:text-[#F8C647]">
              {formatArabicNumber(result.score)} /{" "}
              {formatArabicNumber(result.total_questions)} (
              {formatArabicNumber(Number(result.percentage))}٪)
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={handleReset}
                leftIcon={<RotateCcw className="h-4 w-4" />}
              >
                إعادة المحاولة
              </Button>
              {quiz.teacher_code && (
                <Link
                  href={`/teachers/${quiz.teacher_code}`}
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  صفحة المعلم
                </Link>
              )}
            </div>
          </Card>

          <div className="flex flex-col gap-3">
            {result.review.map((item, idx) => (
              <Card key={item.question_id} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-extrabold text-[var(--text-primary)]">
                    {formatArabicNumber(idx + 1)}. {item.question_ar}
                  </p>
                  {item.is_correct ? (
                    <Badge variant="success" size="sm">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      صحيحة
                    </Badge>
                  ) : (
                    <Badge variant="danger" size="sm">
                      <XCircle className="h-3.5 w-3.5" />
                      خاطئة
                    </Badge>
                  )}
                </div>

                <div className="mt-3 flex flex-col gap-1.5">
                  {item.options_ar.map((opt, optIdx) => {
                    const isCorrectOpt = optIdx === item.correct_option_index;
                    const isSelectedWrong =
                      optIdx === item.selected_index && !item.is_correct;
                    return (
                      <div
                        key={optIdx}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-xs font-bold sm:text-sm",
                          isCorrectOpt
                            ? "border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200"
                            : isSelectedWrong
                              ? "border-red-400 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]"
                        )}
                      >
                        {opt}
                      </div>
                    );
                  })}
                </div>

                {item.explanation_ar && (
                  <p className="mt-2.5 rounded-xl border border-[#C98718]/30 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-[#E6A82A]/10 dark:text-[#F8C647]">
                    التفسير: {item.explanation_ar}
                  </p>
                )}
              </Card>
            ))}
          </div>
        </div>
      ) : questions.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[var(--text-muted)]">
          لا توجد أسئلة مضافة لهذا الامتحان حتى الآن.
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {questions.map((q, idx) => (
            <Card key={q.id} className="p-4 sm:p-5">
              <p className="text-sm font-extrabold text-[var(--text-primary)] sm:text-base">
                {formatArabicNumber(idx + 1)}. {q.question_ar}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options_ar.map((opt, optIdx) => {
                  const chosen = answers[q.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                      }
                      className={cn(
                        "flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-start text-sm font-bold transition-all active:scale-[0.98]",
                        chosen
                          ? "border-[#012B65] bg-[#011738] text-[#F8C647] shadow-xs"
                          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-primary)] hover:border-[#C98718]/50"
                      )}
                    >
                      <span>{opt}</span>
                      {chosen && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}

          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              أجبت عن {formatArabicNumber(answeredCount)} من{" "}
              {formatArabicNumber(questions.length)} أسئلة
            </span>
            <Button
              type="submit"
              variant="emerald"
              size="lg"
              loading={submitting}
              leftIcon={<Send className="h-5 w-5" />}
            >
              إنهاء وتسليم الامتحان
            </Button>
          </Card>
        </form>
      )}
    </div>
  );
}

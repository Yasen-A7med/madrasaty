"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { err, ok, type ActionResult } from "@/domain/common/result";
import {
  computeQuizStats,
  createBookletSchema,
  createQuizSchema,
  submitQuizAnswersSchema,
  type QuizStatsSummary,
} from "@/domain/teacher/catalog";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import type {
  PublicBookletCatalogRpcItem,
  PublicQuizCatalogRpcItem,
  PublicTeacherDirectoryRpcItem,
  PublicTeacherProfileRpcResult,
  QuizQuestionsForStudentRpcResult,
  SubmitQuizAttemptRpcResult,
  TeacherQuizAttemptRpcItem,
} from "@/infrastructure/supabase/database.types";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

export interface TeacherBookletItem {
  readonly id: string;
  readonly titleAr: string;
  readonly descriptionAr: string | null;
  readonly gradeCode: string;
  readonly subjectNameAr: string;
  readonly fileUrl: string;
  readonly pagesCount: number | null;
  readonly isPublished: boolean;
  readonly createdAt: string;
}

export interface TeacherBookletsWorkspaceData {
  readonly teacherCode: string;
  readonly defaultSubjectAr: string;
  readonly teachingSubjects: readonly string[];
  readonly teachingGrades: readonly string[];
  readonly booklets: readonly TeacherBookletItem[];
}

export interface TeacherQuizSummaryItem {
  readonly id: string;
  readonly titleAr: string;
  readonly descriptionAr: string | null;
  readonly gradeCode: string;
  readonly subjectNameAr: string;
  readonly durationMinutes: number;
  readonly passPercent: number;
  readonly isPublished: boolean;
  readonly questionsCount: number;
  readonly stats: QuizStatsSummary;
  readonly createdAt: string;
}

export interface TeacherQuizzesWorkspaceData {
  readonly teacherCode: string;
  readonly defaultSubjectAr: string;
  readonly teachingSubjects: readonly string[];
  readonly teachingGrades: readonly string[];
  readonly quizzes: readonly TeacherQuizSummaryItem[];
  readonly recentAttempts: readonly TeacherQuizAttemptRpcItem[];
}

async function requireActiveTeacherContext() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول بحساب معلم أولاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return err("FORBIDDEN", "حسابك غير مفعل حالياً.");
  }

  const isSuper = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? user.email,
  });

  if (profile.role !== "teacher" && !isSuper) {
    return err("FORBIDDEN", "هذه الميزة مخصصة لحسابات المعلمين فقط.");
  }

  return ok({ user, supabase });
}

/**
 * Public read: lists active teachers directory (zero private PII exposed).
 */
export async function listPublicTeachersAction(): Promise<
  readonly PublicTeacherDirectoryRpcItem[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_teachers_directory");
  if (error || !Array.isArray(data)) {
    return [];
  }
  return data;
}

/**
 * Public read: fetches single public teacher profile by teacher_code (`T-XXXXXX`).
 */
export async function getPublicTeacherProfileAction(
  teacherCode: string
): Promise<PublicTeacherProfileRpcResult> {
  const cleanCode = teacherCode.trim();
  if (!cleanCode) return { found: false };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_teacher_profile", {
    p_teacher_code: cleanCode,
  });
  if (error || !data) {
    return { found: false };
  }
  return data;
}

/**
 * Public read: lists all published study booklets joined safely with teacher display info.
 */
export async function listPublicBookletsAction(): Promise<
  readonly PublicBookletCatalogRpcItem[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_booklets_catalog");
  if (error || !Array.isArray(data)) {
    return [];
  }
  return data;
}

/**
 * Public read: lists all published interactive quizzes having >= 1 question.
 */
export async function listPublicQuizzesAction(): Promise<
  readonly PublicQuizCatalogRpcItem[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_quizzes_catalog");
  if (error || !Array.isArray(data)) {
    return [];
  }
  return data;
}

/**
 * Safe read: loads quiz metadata & questions WITHOUT exposing answer keys pre-submit.
 */
export async function getQuizForStudentAction(
  quizId: string
): Promise<QuizQuestionsForStudentRpcResult> {
  if (!z.string().uuid().safeParse(quizId).success) {
    return { found: false };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_quiz_questions_for_student", {
    p_quiz_id: quizId,
  });
  if (error || !data) {
    return { found: false };
  }
  return data;
}

/**
 * Loads authenticated teacher's booklets management workspace (`/teacher/booklets`).
 */
export async function getTeacherBookletsWorkspaceAction(): Promise<
  ActionResult<TeacherBookletsWorkspaceData>
> {
  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const [tpRes, bookletsRes] = await Promise.all([
    supabase
      .from("teacher_profiles")
      .select("teacher_code, specialty_ar, teaching_subjects, teaching_grades")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("teacher_booklets")
      .select(
        "id, title_ar, description_ar, grade_code, subject_name_ar, file_url, pages_count, is_published, created_at"
      )
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  return ok({
    teacherCode: tpRes.data?.teacher_code ?? "",
    defaultSubjectAr: tpRes.data?.specialty_ar ?? "اللغة العربية",
    teachingSubjects: tpRes.data?.teaching_subjects ?? [],
    teachingGrades: tpRes.data?.teaching_grades ?? [],
    booklets: (bookletsRes.data ?? []).map((b) => ({
      id: b.id,
      titleAr: b.title_ar,
      descriptionAr: b.description_ar,
      gradeCode: b.grade_code,
      subjectNameAr: b.subject_name_ar,
      fileUrl: b.file_url,
      pagesCount: b.pages_count,
      isPublished: b.is_published,
      createdAt: b.created_at,
    })),
  });
}

/**
 * Publishes a new PDF / Drive study booklet for the authenticated teacher.
 */
export async function createTeacherBookletAction(
  rawInput: z.infer<typeof createBookletSchema>
): Promise<ActionResult<{ readonly id: string }>> {
  const parsed = createBookletSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى مراجعة بيانات المذكرة."
    );
  }

  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const rl = await checkRateLimit(`teacher:booklet:create:${user.id}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "تم نشر عدد كبير من المذكرات مؤخراً. انتظر لحظة.");
  }

  const { data, error } = await supabase
    .from("teacher_booklets")
    .insert({
      teacher_id: user.id,
      school_id: parsed.data.schoolId ?? null,
      title_ar: parsed.data.titleAr,
      description_ar: parsed.data.descriptionAr ?? null,
      grade_code: parsed.data.gradeCode,
      subject_name_ar: parsed.data.subjectNameAr,
      file_url: parsed.data.fileUrl,
      pages_count: parsed.data.pagesCount ?? null,
      is_published: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    return err("INTERNAL_ERROR", error?.message ?? "تعذر حفظ المذكرة حالياً.");
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/booklets");
  revalidatePath("/booklets");
  revalidatePath("/teachers");
  return ok({ id: data.id });
}

/**
 * Deletes an owned study booklet.
 */
export async function deleteTeacherBookletAction(
  bookletId: string
): Promise<ActionResult<{ readonly deleted: true }>> {
  if (!z.string().uuid().safeParse(bookletId).success) {
    return err("VALIDATION_ERROR", "معرّف المذكرة غير صالح.");
  }
  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const { error } = await supabase
    .from("teacher_booklets")
    .delete()
    .eq("id", bookletId)
    .eq("teacher_id", user.id);

  if (error) {
    return err("INTERNAL_ERROR", error.message || "تعذر حذف المذكرة.");
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/booklets");
  revalidatePath("/booklets");
  revalidatePath("/teachers");
  return ok({ deleted: true });
}

/**
 * Loads authenticated teacher's quizzes workspace & student attempt results (`/teacher/quizzes`).
 */
export async function getTeacherQuizzesWorkspaceAction(): Promise<
  ActionResult<TeacherQuizzesWorkspaceData>
> {
  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const [tpRes, quizzesRes, attemptsRes] = await Promise.all([
    supabase
      .from("teacher_profiles")
      .select("teacher_code, specialty_ar, teaching_subjects, teaching_grades")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("teacher_quizzes")
      .select(
        "id, title_ar, description_ar, grade_code, subject_name_ar, duration_minutes, pass_percent, is_published, created_at"
      )
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_teacher_quiz_attempts"),
  ]);

  const rawQuizzes = quizzesRes.data ?? [];
  const quizIds = rawQuizzes.map((q) => q.id);

  const questionsCountMap = new Map<string, number>();
  if (quizIds.length > 0) {
    const { data: qqRows } = await supabase
      .from("quiz_questions")
      .select("quiz_id")
      .in("quiz_id", quizIds);
    for (const row of qqRows ?? []) {
      questionsCountMap.set(row.quiz_id, (questionsCountMap.get(row.quiz_id) ?? 0) + 1);
    }
  }

  const attempts = Array.isArray(attemptsRes.data) ? attemptsRes.data : [];
  const attemptsByQuiz = new Map<string, TeacherQuizAttemptRpcItem[]>();
  for (const a of attempts) {
    const bucket = attemptsByQuiz.get(a.quiz_id) ?? [];
    bucket.push(a);
    attemptsByQuiz.set(a.quiz_id, bucket);
  }

  return ok({
    teacherCode: tpRes.data?.teacher_code ?? "",
    defaultSubjectAr: tpRes.data?.specialty_ar ?? "اللغة العربية",
    teachingSubjects: tpRes.data?.teaching_subjects ?? [],
    teachingGrades: tpRes.data?.teaching_grades ?? [],
    quizzes: rawQuizzes.map((q) => ({
      id: q.id,
      titleAr: q.title_ar,
      descriptionAr: q.description_ar,
      gradeCode: q.grade_code,
      subjectNameAr: q.subject_name_ar,
      durationMinutes: q.duration_minutes,
      passPercent: q.pass_percent,
      isPublished: q.is_published,
      questionsCount: questionsCountMap.get(q.id) ?? 0,
      stats: computeQuizStats(attemptsByQuiz.get(q.id) ?? []),
      createdAt: q.created_at,
    })),
    recentAttempts: attempts.slice(0, 30),
  });
}

/**
 * Creates a new MCQ quiz and bulk-inserts its questions atomically (rolls back quiz on failure).
 */
export async function createTeacherQuizAction(
  rawInput: z.infer<typeof createQuizSchema>
): Promise<ActionResult<{ readonly id: string }>> {
  const parsed = createQuizSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى مراجعة بيانات الامتحان والأسئلة."
    );
  }

  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const rl = await checkRateLimit(`teacher:quiz:create:${user.id}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات متكررة لإنشاء امتحانات. انتظر لحظة.");
  }

  const { data: quiz, error: quizErr } = await supabase
    .from("teacher_quizzes")
    .insert({
      teacher_id: user.id,
      school_id: parsed.data.schoolId ?? null,
      title_ar: parsed.data.titleAr,
      description_ar: parsed.data.descriptionAr ?? null,
      grade_code: parsed.data.gradeCode,
      subject_name_ar: parsed.data.subjectNameAr,
      duration_minutes: parsed.data.durationMinutes,
      pass_percent: parsed.data.passPercent,
      is_published: true,
    })
    .select("id")
    .single();

  if (quizErr || !quiz) {
    return err("INTERNAL_ERROR", quizErr?.message ?? "تعذر إنشاء الامتحان حالياً.");
  }

  const questionsPayload = parsed.data.questions.map((q, index) => ({
    quiz_id: quiz.id,
    sort_order: index + 1,
    question_ar: q.questionAr,
    options_ar: q.optionsAr,
    correct_option_index: q.correctOptionIndex,
    explanation_ar: q.explanationAr ?? null,
  }));

  const { error: qErr } = await supabase
    .from("quiz_questions")
    .insert(questionsPayload);

  if (qErr) {
    await supabase.from("teacher_quizzes").delete().eq("id", quiz.id).eq("teacher_id", user.id);
    return err("INTERNAL_ERROR", qErr.message || "تعذر حفظ أسئلة الامتحان.");
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/quizzes");
  revalidatePath("/quizzes");
  revalidatePath("/teachers");
  return ok({ id: quiz.id });
}

/**
 * Deletes an owned quiz (cascades questions & attempts).
 */
export async function deleteTeacherQuizAction(
  quizId: string
): Promise<ActionResult<{ readonly deleted: true }>> {
  if (!z.string().uuid().safeParse(quizId).success) {
    return err("VALIDATION_ERROR", "معرّف الامتحان غير صالح.");
  }
  const ctx = await requireActiveTeacherContext();
  if (!ctx.ok) return ctx;
  const { user, supabase } = ctx.data;

  const { error } = await supabase
    .from("teacher_quizzes")
    .delete()
    .eq("id", quizId)
    .eq("teacher_id", user.id);

  if (error) {
    return err("INTERNAL_ERROR", error.message || "تعذر حذف الامتحان.");
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/quizzes");
  revalidatePath("/quizzes");
  revalidatePath("/teachers");
  return ok({ deleted: true });
}

/**
 * Submits student's MCQ quiz answers and computes score/review strictly on the Postgres server.
 */
export async function submitQuizAttemptAction(
  rawInput: z.infer<typeof submitQuizAnswersSchema>
): Promise<ActionResult<Extract<SubmitQuizAttemptRpcResult, { ok: true }>>> {
  const parsed = submitQuizAnswersSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "يرجى التأكد من إجاباتك والمحاولة مرة أخرى.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يجب تسجيل الدخول لتسليم الامتحان وحفظ النتيجة.");
  }

  const rl = await checkRateLimit(`quiz:submit:${user.id}:${parsed.data.quizId}`, {
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "يرجى الانتظار قبل إعادة تسليم الامتحان.");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("submit_quiz_attempt", {
    p_quiz_id: parsed.data.quizId,
    p_answers: parsed.data.answers,
  });

  if (error || !data) {
    return err("INTERNAL_ERROR", error?.message ?? "تعذر تصحيح الامتحان حالياً.");
  }

  if (!data.ok) {
    return err(
      data.code === "unauthenticated" ? "UNAUTHORIZED" : "VALIDATION_ERROR",
      data.message_ar
    );
  }

  revalidatePath(`/quizzes/${parsed.data.quizId}`);
  revalidatePath("/teacher/quizzes");
  return ok(data);
}

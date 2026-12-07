import { z } from "zod";
import { OFFICIAL_K12_CURRICULUM } from "@/domain/academic/k12-curriculum";
import type { StageCode } from "@/domain/academic/schemas";

export type TeacherSubjectCategory =
  | "core"
  | "sciences"
  | "humanities"
  | "business"
  | "languages"
  | "activities";

export interface OfficialTeacherSubjectItem {
  readonly code: string;
  readonly nameAr: string;
  readonly category: TeacherSubjectCategory;
  readonly shortStageHintAr: string;
}

/**
 * Curated Egyptian Public Arabic MOE 2026/2027 teaching subjects catalog.
 * Excludes Languages/Experimental & Al-Azhar tracks strictly.
 */
export const OFFICIAL_TEACHER_SUBJECTS: readonly OfficialTeacherSubjectItem[] = [
  { code: "ARABIC", nameAr: "اللغة العربية", category: "core", shortStageHintAr: "ابتدائي · إعدادي · ثانوي" },
  { code: "ENGLISH", nameAr: "اللغة الإنجليزية", category: "languages", shortStageHintAr: "ابتدائي · إعدادي · ثانوي" },
  { code: "MATH", nameAr: "الرياضيات", category: "core", shortStageHintAr: "جميع المراحل + البكالوريا" },
  { code: "SCIENCE", nameAr: "العلوم", category: "sciences", shortStageHintAr: "الابتدائي والإعدادي" },
  { code: "INTEGRATED_SCIENCE", nameAr: "العلوم المتكاملة", category: "sciences", shortStageHintAr: "الأول الثانوي" },
  { code: "SOCIAL_STUDIES", nameAr: "الدراسات الاجتماعية", category: "humanities", shortStageHintAr: "الابتدائي والإعدادي" },
  { code: "PHYSICS", nameAr: "الفيزياء", category: "sciences", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "CHEMISTRY", nameAr: "الكيمياء", category: "sciences", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "BIOLOGY", nameAr: "الأحياء", category: "sciences", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "HISTORY", nameAr: "التاريخ", category: "humanities", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "GEOGRAPHY", nameAr: "الجغرافيا", category: "humanities", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "PHILOSOPHY_LOGIC", nameAr: "الفلسفة والمنطق", category: "humanities", shortStageHintAr: "الأول الثانوي" },
  { code: "PSYCHOLOGY", nameAr: "علم النفس والاجتماع", category: "humanities", shortStageHintAr: "ثانوية عامة · بكالوريا" },
  { code: "STATISTICS", nameAr: "الإحصاء", category: "business", shortStageHintAr: "أدبي · بكالوريا" },
  { code: "ECONOMICS", nameAr: "الاقتصاد", category: "business", shortStageHintAr: "بكالوريا مسار الأعمال" },
  { code: "PROGRAMMING_AI", nameAr: "البرمجة والذكاء الاصطناعي", category: "sciences", shortStageHintAr: "أولى ثانوي · هندسة وحاسب" },
  { code: "ACCOUNTING", nameAr: "المحاسبة", category: "business", shortStageHintAr: "بكالوريا مسار الأعمال" },
  { code: "BUSINESS_ADMIN", nameAr: "إدارة الأعمال", category: "business", shortStageHintAr: "بكالوريا مسار الأعمال" },
  { code: "FINANCIAL_LITERACY", nameAr: "الثقافة المالية", category: "business", shortStageHintAr: "الثاني الثانوي بكالوريا" },
  { code: "FRENCH", nameAr: "اللغة الفرنسية", category: "languages", shortStageHintAr: "المرحلة الثانوية" },
  { code: "GERMAN", nameAr: "اللغة الألمانية", category: "languages", shortStageHintAr: "المرحلة الثانوية" },
  { code: "ITALIAN", nameAr: "اللغة الإيطالية", category: "languages", shortStageHintAr: "المرحلة الثانوية" },
  { code: "ICT", nameAr: "تكنولوجيا المعلومات", category: "activities", shortStageHintAr: "الابتدائي والإعدادي" },
  { code: "RELIGION", nameAr: "التربية الدينية", category: "activities", shortStageHintAr: "جميع المراحل" },
  { code: "PHYSICAL_EDUCATION", nameAr: "التربية الرياضية", category: "activities", shortStageHintAr: "جميع المراحل" },
];

export interface OfficialGradeGroup {
  readonly key: "primary" | "preparatory" | "sec_general" | "sec_baccalaureate";
  readonly stageCode: StageCode;
  readonly labelAr: string;
  readonly grades: ReadonlyArray<{
    readonly code: string;
    readonly nameAr: string;
    readonly shortNameAr: string;
  }>;
}

export const OFFICIAL_GRADE_GROUPS: readonly OfficialGradeGroup[] = [
  {
    key: "primary",
    stageCode: "primary",
    labelAr: "الابتدائي",
    grades: OFFICIAL_K12_CURRICULUM.filter((g) => g.stageCode === "primary").map((g) => ({
      code: g.code,
      nameAr: g.nameAr,
      shortNameAr: g.shortNameAr,
    })),
  },
  {
    key: "preparatory",
    stageCode: "preparatory",
    labelAr: "الإعدادي",
    grades: OFFICIAL_K12_CURRICULUM.filter((g) => g.stageCode === "preparatory").map((g) => ({
      code: g.code,
      nameAr: g.nameAr,
      shortNameAr: g.shortNameAr,
    })),
  },
  {
    key: "sec_general",
    stageCode: "secondary",
    labelAr: "ثانوية عامة",
    grades: OFFICIAL_K12_CURRICULUM.filter(
      (g) => g.stageCode === "secondary" && g.educationSystem === "general"
    ).map((g) => ({
      code: g.code,
      nameAr: g.nameAr,
      shortNameAr: g.shortNameAr,
    })),
  },
  {
    key: "sec_baccalaureate",
    stageCode: "secondary",
    labelAr: "البكالوريا",
    grades: OFFICIAL_K12_CURRICULUM.filter(
      (g) => g.stageCode === "secondary" && g.educationSystem === "baccalaureate"
    ).map((g) => ({
      code: g.code,
      nameAr: g.nameAr,
      shortNameAr: g.shortNameAr,
    })),
  },
];

export function getOfficialGradeLabelAr(code?: string | null): string {
  if (!code) return "جميع الصفوف";
  const match = OFFICIAL_K12_CURRICULUM.find((g) => g.code === code);
  return match?.nameAr ?? code;
}

export function getOfficialGradeShortLabelAr(code?: string | null): string {
  if (!code) return "";
  const match = OFFICIAL_K12_CURRICULUM.find((g) => g.code === code);
  return match?.shortNameAr ?? code;
}

export function getGradeStageBucket(
  code?: string | null
): OfficialGradeGroup["key"] | null {
  if (!code) return null;
  for (const grp of OFFICIAL_GRADE_GROUPS) {
    if (grp.grades.some((g) => g.code === code)) return grp.key;
  }
  return null;
}

const VALID_GRADE_CODES = new Set(OFFICIAL_K12_CURRICULUM.map((g) => g.code));

export const createBookletSchema = z.object({
  titleAr: z.string().trim().min(3, "عنوان المذكرة يجب أن لا يقل عن ٣ أحرف").max(160),
  descriptionAr: z.string().trim().max(400).optional().nullable(),
  gradeCode: z
    .string()
    .trim()
    .refine((c) => VALID_GRADE_CODES.has(c as (typeof OFFICIAL_K12_CURRICULUM)[number]["code"]), {
      message: "الصف الدراسي المختار غير معتمد في التعليم العام العربي.",
    }),
  subjectNameAr: z.string().trim().min(2, "اختر المادة الدراسية").max(120),
  fileUrl: z
    .string()
    .trim()
    .url("أدخل رابطاً صحيحاً للمذكرة")
    .refine((u) => /^https:\/\//i.test(u), {
      message: "يجب أن يبدأ رابط المذكرة بـ https:// لضمان الأمان.",
    }),
  pagesCount: z.coerce
    .number()
    .int()
    .min(1, "عدد الصفحات لا يقل عن ١")
    .max(2000, "الحد الأقصى ٢٠٠٠ صفحة")
    .optional()
    .nullable(),
  schoolId: z.string().uuid().optional().nullable(),
});

export const quizQuestionInputSchema = z
  .object({
    questionAr: z.string().trim().min(2, "اكتب نص السؤال بوضوح").max(500),
    optionsAr: z
      .array(z.string().trim().min(1, "أدخل نص الاختيار").max(200))
      .min(2, "يجب إدخال اختيارين على الأقل")
      .max(4, "الحد الأقصى ٤ اختيارات لكل سؤال"),
    correctOptionIndex: z.coerce.number().int().min(0).max(3),
    explanationAr: z.string().trim().max(400).optional().nullable(),
  })
  .refine((q) => q.correctOptionIndex < q.optionsAr.length, {
    message: "رقم الإجابة الصحيحة خارج نطاق الاختيارات المتاحة.",
    path: ["correctOptionIndex"],
  });

export const createQuizSchema = z.object({
  titleAr: z.string().trim().min(3, "عنوان الامتحان لا يقل عن ٣ أحرف").max(160),
  descriptionAr: z.string().trim().max(400).optional().nullable(),
  gradeCode: z
    .string()
    .trim()
    .refine((c) => VALID_GRADE_CODES.has(c as (typeof OFFICIAL_K12_CURRICULUM)[number]["code"]), {
      message: "الصف الدراسي المختار غير معتمد في التعليم العام العربي.",
    }),
  subjectNameAr: z.string().trim().min(2, "اختر المادة الدراسية").max(120),
  durationMinutes: z.coerce.number().int().min(2, "المدة لا تقل عن دقيقتين").max(180).default(15),
  passPercent: z.coerce.number().int().min(10).max(100).default(50),
  schoolId: z.string().uuid().optional().nullable(),
  questions: z
    .array(quizQuestionInputSchema)
    .min(1, "أضف سؤالاً واحداً على الأقل")
    .max(40, "الحد الأقصى ٤٠ سؤالاً للامتحان الواحد"),
});

export const submitQuizAnswersSchema = z.object({
  quizId: z.string().uuid("معرّف الامتحان غير صالح"),
  answers: z.record(z.string().uuid(), z.number().int().min(0).max(3)),
});

export const teacherTeachingProfileSchema = z.object({
  teachingSubjects: z.array(z.string().trim().min(2).max(120)).max(12).default([]),
  teachingGrades: z
    .array(
      z.string().trim().refine((c) => VALID_GRADE_CODES.has(c as (typeof OFFICIAL_K12_CURRICULUM)[number]["code"]))
    )
    .max(15)
    .default([]),
  bioAr: z.string().trim().max(400).optional().nullable(),
  whatsappPhone: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^01[0125][0-9]{8}$/.test(v),
      "رقم الواتساب المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01"
    )
    .optional()
    .nullable(),
});

export interface QuizStatsSummary {
  readonly attemptsCount: number;
  readonly averagePercent: number;
  readonly passRatePercent: number;
  readonly bestPercent: number;
}

/**
 * Pure analytics summary calculator over submitted quiz attempts.
 */
export function computeQuizStats(
  attempts: ReadonlyArray<{ readonly percentage: number; readonly passed: boolean }>
): QuizStatsSummary {
  if (attempts.length === 0) {
    return {
      attemptsCount: 0,
      averagePercent: 0,
      passRatePercent: 0,
      bestPercent: 0,
    };
  }

  let sum = 0;
  let passedCount = 0;
  let best = 0;

  for (const a of attempts) {
    const pct = Number(a.percentage) || 0;
    sum += pct;
    if (a.passed) passedCount += 1;
    if (pct > best) best = pct;
  }

  return {
    attemptsCount: attempts.length,
    averagePercent: Math.round((sum / attempts.length) * 10) / 10,
    passRatePercent: Math.round((passedCount / attempts.length) * 100),
    bestPercent: Math.round(best * 10) / 10,
  };
}

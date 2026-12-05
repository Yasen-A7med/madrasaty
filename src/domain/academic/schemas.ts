import { z } from "zod";

export const STAGE_CODES = {
  PRIMARY: "primary",
  PREPARATORY: "preparatory",
  SECONDARY: "secondary",
} as const;

export type StageCode = (typeof STAGE_CODES)[keyof typeof STAGE_CODES];
export const StageCodeSchema = z.enum(["primary", "preparatory", "secondary"]);

export const EDUCATION_SYSTEMS = {
  GENERAL: "general",
  BACCALAUREATE: "baccalaureate",
} as const;

export type EducationSystem = (typeof EDUCATION_SYSTEMS)[keyof typeof EDUCATION_SYSTEMS];
export const EducationSystemSchema = z.enum(["general", "baccalaureate"]);

export const GRADE_CODES = {
  PRIM_1: "PRIM_1",
  PRIM_2: "PRIM_2",
  PRIM_3: "PRIM_3",
  PRIM_4: "PRIM_4",
  PRIM_5: "PRIM_5",
  PRIM_6: "PRIM_6",
  PREP_1: "PREP_1",
  PREP_2: "PREP_2",
  PREP_3: "PREP_3",
  SEC_1_GEN: "SEC_1_GEN",
  SEC_2_GEN: "SEC_2_GEN",
  SEC_3_GEN: "SEC_3_GEN",
  SEC_1_BACC: "SEC_1_BACC",
  SEC_2_BACC: "SEC_2_BACC",
  SEC_3_BACC: "SEC_3_BACC",
} as const;

export type OfficialGradeCode = (typeof GRADE_CODES)[keyof typeof GRADE_CODES];

export const TRACK_CODES = {
  GENERAL: "GENERAL",
  SCI: "SCI",
  LIT: "LIT",
  SCI_BIO: "SCI_BIO",
  SCI_MATH: "SCI_MATH",
  ENGINEERING: "ENG_TRACK",
  MEDICINE_LIFE: "MED_TRACK",
  BUSINESS: "BUS_TRACK",
  ARTS_HUMANITIES: "ART_TRACK",
} as const;

export const ELECTIVE_GROUPS = {
  TRACK_SPEC: "TRACK_SPEC",
  SECOND_LANG: "SECOND_LANG",
  NON_GRADED: "NON_GRADED",
} as const;

export const SubjectCategorySchema = z.enum(["COMMON", "TRACK_CORE", "TRACK_ELECTIVE"]);
export type SubjectCategory = z.infer<typeof SubjectCategorySchema>;

export const GradeCodeSchema = z.string().min(2).max(32);
export const TrackCodeSchema = z.string().min(2).max(32);
export const ElectiveGroupSchema = z.string().min(1).max(32).nullable();

export const AcademicGradeSchema = z.object({
  id: z.string().uuid(),
  schoolId: z.string().uuid(),
  code: GradeCodeSchema,
  nameAr: z.string().min(1),
  nameEn: z.string().min(1).optional(),
  stageCode: StageCodeSchema.default("secondary"),
  educationSystem: EducationSystemSchema.nullable().optional(),
  isActive: z.boolean().default(true),
});
export type AcademicGrade = z.infer<typeof AcademicGradeSchema>;

export const AcademicTrackSchema = z.object({
  id: z.string().uuid(),
  schoolId: z.string().uuid(),
  gradeId: z.string().uuid(),
  code: TrackCodeSchema,
  nameAr: z.string().min(1),
  nameEn: z.string().min(1).optional(),
  isActive: z.boolean().default(true),
});
export type AcademicTrack = z.infer<typeof AcademicTrackSchema>;

export const SubjectSchema = z.object({
  id: z.string().uuid(),
  schoolId: z.string().uuid(),
  gradeId: z.string().uuid(),
  code: z.string().min(2).max(40),
  nameAr: z.string().min(1),
  nameEn: z.string().min(1).optional(),
  category: SubjectCategorySchema,
  isGraded: z.boolean().optional(),
  passThresholdPct: z.number().int().min(0).max(100).nullable().optional(),
  isActive: z.boolean().default(true),
});
export type Subject = z.infer<typeof SubjectSchema>;

export const TrackSubjectRuleSchema = z
  .object({
    schoolId: z.string().uuid(),
    gradeId: z.string().uuid(),
    trackId: z.string().uuid(),
    subjectId: z.string().uuid(),
    isElective: z.boolean().default(false),
    electiveGroup: ElectiveGroupSchema.default(null),
  })
  .refine((rule) => !rule.isElective || rule.electiveGroup !== null, {
    message: "Elective track subject rules must specify an electiveGroup",
    path: ["electiveGroup"],
  });
export type TrackSubjectRule = z.infer<typeof TrackSubjectRuleSchema>;

export const StudentEnrollmentSchema = z.object({
  id: z.string().uuid(),
  schoolId: z.string().uuid(),
  studentId: z.string().uuid(),
  gradeId: z.string().uuid(),
  trackId: z.string().uuid(),
  secondLanguageSubjectId: z.string().uuid().nullable().optional(),
  selectedElectives: z.record(z.string().min(1), z.string().uuid()).default({}),
  isActive: z.boolean().default(true),
});
export type StudentEnrollment = z.infer<typeof StudentEnrollmentSchema>;

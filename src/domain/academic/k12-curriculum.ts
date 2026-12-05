import type { EducationSystem, OfficialGradeCode, StageCode } from "./schemas";

export interface CurriculumStageMeta {
  readonly code: StageCode;
  readonly labelAr: string;
  readonly shortLabelAr: string;
  readonly summaryAr: string;
  readonly decreeCitationAr: string;
}

export interface SecondarySystemMeta {
  readonly code: EducationSystem;
  readonly labelAr: string;
  readonly shortLabelAr: string;
  readonly summaryAr: string;
  readonly decreeCitationAr: string;
}

export interface OfficialSubjectMeta {
  readonly code: string;
  readonly nameAr: string;
  readonly isGraded: boolean;
  readonly marks: number | null;
  readonly passThresholdPct: number | null;
  readonly noteAr?: string;
}

export interface OfficialTrackMeta {
  readonly code: string;
  readonly nameAr: string;
  readonly exclusiveElectiveCount?: number;
  readonly subjects: readonly OfficialSubjectMeta[];
}

export interface OfficialGradeCurriculumSpec {
  readonly code: OfficialGradeCode;
  readonly sortOrder: number;
  readonly stageCode: StageCode;
  readonly educationSystem: EducationSystem | null;
  readonly nameAr: string;
  readonly shortNameAr: string;
  readonly totalMarks: number | null;
  readonly hasBranchSelection: boolean;
  readonly commonGraded: readonly OfficialSubjectMeta[];
  readonly commonNonGraded: readonly OfficialSubjectMeta[];
  readonly tracks: readonly OfficialTrackMeta[];
}

export const CURRICULUM_STAGES: readonly CurriculumStageMeta[] = [
  {
    code: "primary",
    labelAr: "المرحلة الابتدائية",
    shortLabelAr: "الابتدائي",
    summaryAr: "الصفوف من الأول إلى السادس الابتدائي — التعليم العام العربي.",
    decreeCitationAr: "القرار الوزاري ١٣٦ لسنة ٢٠٢٤",
  },
  {
    code: "preparatory",
    labelAr: "المرحلة الإعدادية",
    shortLabelAr: "الإعدادي",
    summaryAr: "الصفوف من الأول إلى الثالث الإعدادي (٢٨٠ درجة للـ ٥ مواد الأساسية).",
    decreeCitationAr: "القراران الوزاريان ١٣٧ لسنة ٢٠٢٤ و٢٢٠ لسنة ٢٠٢٥",
  },
  {
    code: "secondary",
    labelAr: "المرحلة الثانوية",
    shortLabelAr: "الثانوي",
    summaryAr: "نظامان مستقلان: الثانوية العامة (النظام الحديث) ونظام البكالوريا المصرية.",
    decreeCitationAr: "القرارات ١٣٨/٢٠٢٤ و٢٣٤/٢٠٢٥ و٢١٣/٢٠٢٥ و١٥٠/٢٠٢٦",
  },
];

export const SECONDARY_SYSTEMS: readonly SecondarySystemMeta[] = [
  {
    code: "general",
    labelAr: "الثانوية العامة (النظام الحديث)",
    shortLabelAr: "ثانوية عامة",
    summaryAr: "الأول الثانوي (عام)، الثاني الثانوي (علمي / أدبي)، الثالث الثانوي (علمي علوم / علمي رياضة / أدبي).",
    decreeCitationAr: "القراران ١٣٨ لسنة ٢٠٢٤ و٢٣٤ لسنة ٢٠٢٥",
  },
  {
    code: "baccalaureate",
    labelAr: "نظام البكالوريا المصرية",
    shortLabelAr: "البكالوريا المصرية",
    summaryAr: "المرحلة التمهيدية بالصف الأول، و٤ مسارات تخصصية بالصفين الثاني (٤٠٠ درجة) والثالث (٢٠٠ درجة).",
    decreeCitationAr: "تعديل قانون التعليم يوليو ٢٠٢٥ والقراران ٢١٣/٢٠٢٥ و١٥٠/٢٠٢٦",
  },
];

const NON_GRADED_RELIGION: OfficialSubjectMeta = {
  code: "RELIGION",
  nameAr: "التربية الدينية",
  isGraded: false,
  marks: null,
  passThresholdPct: 70,
  noteAr: "شرط النجاح ٧٠٪",
};

const NON_GRADED_PE_PRIMARY: OfficialSubjectMeta = {
  code: "PHYSICAL_EDUCATION",
  nameAr: "التربية البدنية والصحية",
  isGraded: false,
  marks: null,
  passThresholdPct: 50,
};

const NON_GRADED_PE: OfficialSubjectMeta = {
  code: "PHYSICAL_EDUCATION",
  nameAr: "التربية الرياضية",
  isGraded: false,
  marks: null,
  passThresholdPct: null,
};

const PRIMARY_1_2_COMMON_GRADED: readonly OfficialSubjectMeta[] = [
  { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: null, passThresholdPct: null },
  { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: null, passThresholdPct: null },
  { code: "ENGLISH", nameAr: "اللغة الإنجليزية", isGraded: true, marks: null, passThresholdPct: null },
  { code: "MULTIDISCIPLINARY", nameAr: "متعدد التخصصات", isGraded: true, marks: null, passThresholdPct: null },
];

const PRIMARY_4_6_COMMON_GRADED: readonly OfficialSubjectMeta[] = [
  { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: 100, passThresholdPct: null },
  { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: 100, passThresholdPct: null },
  { code: "ENGLISH", nameAr: "اللغة الإنجليزية", isGraded: true, marks: 100, passThresholdPct: null },
  { code: "SCIENCE", nameAr: "العلوم", isGraded: true, marks: 100, passThresholdPct: null },
  { code: "SOCIAL_STUDIES", nameAr: "الدراسات الاجتماعية", isGraded: true, marks: 100, passThresholdPct: null },
];

const PRIMARY_4_6_NON_GRADED: readonly OfficialSubjectMeta[] = [
  NON_GRADED_RELIGION,
  { code: "ICT", nameAr: "تكنولوجيا المعلومات والاتصالات", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "VOCATIONAL_SKILLS", nameAr: "المهارات المهنية", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "VALUES", nameAr: "القيم واحترام الآخر", isGraded: false, marks: null, passThresholdPct: null },
  { code: "ART_EDUCATION", nameAr: "التربية الفنية", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "MUSIC_EDUCATION", nameAr: "التربية الموسيقية", isGraded: false, marks: null, passThresholdPct: null },
  NON_GRADED_PE_PRIMARY,
];

const PREP_GRADED: readonly OfficialSubjectMeta[] = [
  { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: 80, passThresholdPct: null },
  { code: "ENGLISH", nameAr: "اللغة الإنجليزية", isGraded: true, marks: 60, passThresholdPct: null },
  { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: 60, passThresholdPct: null },
  { code: "SCIENCE", nameAr: "العلوم", isGraded: true, marks: 40, passThresholdPct: null },
  { code: "SOCIAL_STUDIES", nameAr: "الدراسات الاجتماعية", isGraded: true, marks: 40, passThresholdPct: null },
];

const PREP_NON_GRADED: readonly OfficialSubjectMeta[] = [
  NON_GRADED_RELIGION,
  { code: "COMPUTER_ICT", nameAr: "الكمبيوتر وتكنولوجيا المعلومات", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "ART_EDUCATION", nameAr: "التربية الفنية", isGraded: false, marks: null, passThresholdPct: 50 },
  NON_GRADED_PE,
];

const SEC_LANG2_NON_GRADED: readonly OfficialSubjectMeta[] = [
  { code: "FRENCH_2", nameAr: "اللغة الفرنسية", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "GERMAN_2", nameAr: "اللغة الألمانية", isGraded: false, marks: null, passThresholdPct: 50 },
  { code: "ITALIAN_2", nameAr: "اللغة الإيطالية", isGraded: false, marks: null, passThresholdPct: 50 },
];

/**
 * Single authoritative 2026/2027 Egyptian Public Arabic MOE curriculum matrix
 * used across domain logic, UI cascading pickers, and `/curriculum`.
 */
export const OFFICIAL_K12_CURRICULUM: readonly OfficialGradeCurriculumSpec[] = [
  {
    code: "PRIM_1",
    sortOrder: 1,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف الأول الابتدائي",
    shortNameAr: "أولى ابتدائي",
    totalMarks: null,
    hasBranchSelection: false,
    commonGraded: PRIMARY_1_2_COMMON_GRADED,
    commonNonGraded: [
      NON_GRADED_RELIGION,
      NON_GRADED_PE_PRIMARY,
      { code: "TOKKATSU", nameAr: "أنشطة التوكاتسو", isGraded: false, marks: null, passThresholdPct: null },
    ],
    tracks: [],
  },
  {
    code: "PRIM_2",
    sortOrder: 2,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف الثاني الابتدائي",
    shortNameAr: "تانية ابتدائي",
    totalMarks: null,
    hasBranchSelection: false,
    commonGraded: PRIMARY_1_2_COMMON_GRADED,
    commonNonGraded: [
      NON_GRADED_RELIGION,
      NON_GRADED_PE_PRIMARY,
      { code: "TOKKATSU", nameAr: "أنشطة التوكاتسو", isGraded: false, marks: null, passThresholdPct: null },
    ],
    tracks: [],
  },
  {
    code: "PRIM_3",
    sortOrder: 3,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف الثالث الابتدائي",
    shortNameAr: "تالتة ابتدائي",
    totalMarks: null,
    hasBranchSelection: false,
    commonGraded: PRIMARY_1_2_COMMON_GRADED,
    commonNonGraded: [
      NON_GRADED_RELIGION,
      { code: "VALUES", nameAr: "القيم واحترام الآخر", isGraded: false, marks: null, passThresholdPct: null },
      NON_GRADED_PE_PRIMARY,
      { code: "TOKKATSU", nameAr: "أنشطة التوكاتسو", isGraded: false, marks: null, passThresholdPct: null },
    ],
    tracks: [],
  },
  {
    code: "PRIM_4",
    sortOrder: 4,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف الرابع الابتدائي",
    shortNameAr: "رابعة ابتدائي",
    totalMarks: 500,
    hasBranchSelection: false,
    commonGraded: PRIMARY_4_6_COMMON_GRADED,
    commonNonGraded: PRIMARY_4_6_NON_GRADED,
    tracks: [],
  },
  {
    code: "PRIM_5",
    sortOrder: 5,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف الخامس الابتدائي",
    shortNameAr: "خامسة ابتدائي",
    totalMarks: 500,
    hasBranchSelection: false,
    commonGraded: PRIMARY_4_6_COMMON_GRADED,
    commonNonGraded: PRIMARY_4_6_NON_GRADED,
    tracks: [],
  },
  {
    code: "PRIM_6",
    sortOrder: 6,
    stageCode: "primary",
    educationSystem: null,
    nameAr: "الصف السادس الابتدائي",
    shortNameAr: "سادسة ابتدائي",
    totalMarks: 500,
    hasBranchSelection: false,
    commonGraded: PRIMARY_4_6_COMMON_GRADED,
    commonNonGraded: PRIMARY_4_6_NON_GRADED,
    tracks: [],
  },
  {
    code: "PREP_1",
    sortOrder: 7,
    stageCode: "preparatory",
    educationSystem: null,
    nameAr: "الصف الأول الإعدادي",
    shortNameAr: "أولى إعدادي",
    totalMarks: 280,
    hasBranchSelection: false,
    commonGraded: PREP_GRADED,
    commonNonGraded: PREP_NON_GRADED,
    tracks: [],
  },
  {
    code: "PREP_2",
    sortOrder: 8,
    stageCode: "preparatory",
    educationSystem: null,
    nameAr: "الصف الثاني الإعدادي",
    shortNameAr: "تانية إعدادي",
    totalMarks: 280,
    hasBranchSelection: false,
    commonGraded: PREP_GRADED,
    commonNonGraded: PREP_NON_GRADED,
    tracks: [],
  },
  {
    code: "PREP_3",
    sortOrder: 9,
    stageCode: "preparatory",
    educationSystem: null,
    nameAr: "الصف الثالث الإعدادي",
    shortNameAr: "تالتة إعدادي (الشهادة)",
    totalMarks: 280,
    hasBranchSelection: false,
    commonGraded: PREP_GRADED,
    commonNonGraded: PREP_NON_GRADED,
    tracks: [],
  },
  {
    code: "SEC_1_GEN",
    sortOrder: 10,
    stageCode: "secondary",
    educationSystem: "general",
    nameAr: "الصف الأول الثانوي — عام",
    shortNameAr: "أولى ثانوي (عام)",
    totalMarks: null,
    hasBranchSelection: false,
    commonGraded: [
      { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: null, passThresholdPct: null },
      { code: "ENGLISH_1", nameAr: "اللغة الأجنبية الأولى", isGraded: true, marks: null, passThresholdPct: null },
      { code: "HISTORY", nameAr: "التاريخ", isGraded: true, marks: null, passThresholdPct: null },
      { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: null, passThresholdPct: null },
      { code: "INTEGRATED_SCIENCE", nameAr: "العلوم المتكاملة", isGraded: true, marks: null, passThresholdPct: null },
      { code: "PHILOSOPHY_LOGIC", nameAr: "الفلسفة والمنطق", isGraded: true, marks: null, passThresholdPct: null },
    ],
    commonNonGraded: [
      NON_GRADED_RELIGION,
      ...SEC_LANG2_NON_GRADED,
      { code: "PROGRAMMING_AI", nameAr: "البرمجة والذكاء الاصطناعي", isGraded: false, marks: null, passThresholdPct: 50 },
      NON_GRADED_PE,
    ],
    tracks: [],
  },
  {
    code: "SEC_2_GEN",
    sortOrder: 11,
    stageCode: "secondary",
    educationSystem: "general",
    nameAr: "الصف الثاني الثانوي — عام",
    shortNameAr: "تانية ثانوي (عام)",
    totalMarks: 380,
    hasBranchSelection: true,
    commonGraded: [
      { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: null, passThresholdPct: null },
      { code: "ENGLISH_1", nameAr: "اللغة الأجنبية الأولى", isGraded: true, marks: null, passThresholdPct: null },
      { code: "HISTORY", nameAr: "التاريخ", isGraded: true, marks: null, passThresholdPct: null },
      { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: null, passThresholdPct: null },
    ],
    commonNonGraded: [
      NON_GRADED_RELIGION,
      ...SEC_LANG2_NON_GRADED,
      { code: "NATIONAL_EDUCATION", nameAr: "التربية الوطنية", isGraded: false, marks: null, passThresholdPct: 50 },
      NON_GRADED_PE,
    ],
    tracks: [
      {
        code: "SCI",
        nameAr: "الشعبة العلمية",
        subjects: [
          { code: "PHYSICS", nameAr: "الفيزياء", isGraded: true, marks: null, passThresholdPct: null },
          { code: "CHEMISTRY", nameAr: "الكيمياء", isGraded: true, marks: null, passThresholdPct: null },
        ],
      },
      {
        code: "LIT",
        nameAr: "الشعبة الأدبية",
        subjects: [
          { code: "GEOGRAPHY", nameAr: "الجغرافيا", isGraded: true, marks: null, passThresholdPct: null },
          { code: "PSYCHOLOGY_SOCIOLOGY", nameAr: "علم النفس والاجتماع", isGraded: true, marks: null, passThresholdPct: null },
        ],
      },
    ],
  },
  {
    code: "SEC_3_GEN",
    sortOrder: 12,
    stageCode: "secondary",
    educationSystem: "general",
    nameAr: "الصف الثالث الثانوي — عام",
    shortNameAr: "تالتة ثانوي (عام)",
    totalMarks: 320,
    hasBranchSelection: true,
    commonGraded: [
      { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: 80, passThresholdPct: null },
      { code: "ENGLISH_1", nameAr: "اللغة الأجنبية الأولى", isGraded: true, marks: 60, passThresholdPct: null },
    ],
    commonNonGraded: [
      NON_GRADED_RELIGION,
      ...SEC_LANG2_NON_GRADED,
      { code: "NATIONAL_EDUCATION", nameAr: "التربية الوطنية", isGraded: false, marks: null, passThresholdPct: 50 },
      NON_GRADED_PE,
    ],
    tracks: [
      {
        code: "SCI_BIO",
        nameAr: "شعبة علمي علوم",
        subjects: [
          { code: "BIOLOGY", nameAr: "الأحياء", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "CHEMISTRY", nameAr: "الكيمياء", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "PHYSICS", nameAr: "الفيزياء", isGraded: true, marks: 60, passThresholdPct: null },
        ],
      },
      {
        code: "SCI_MATH",
        nameAr: "شعبة علمي رياضة",
        subjects: [
          { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "CHEMISTRY", nameAr: "الكيمياء", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "PHYSICS", nameAr: "الفيزياء", isGraded: true, marks: 60, passThresholdPct: null },
        ],
      },
      {
        code: "LIT",
        nameAr: "الشعبة الأدبية",
        subjects: [
          { code: "HISTORY", nameAr: "التاريخ", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "GEOGRAPHY", nameAr: "الجغرافيا", isGraded: true, marks: 60, passThresholdPct: null },
          { code: "STATISTICS", nameAr: "الإحصاء", isGraded: true, marks: 60, passThresholdPct: null },
        ],
      },
    ],
  },
  {
    code: "SEC_1_BACC",
    sortOrder: 13,
    stageCode: "secondary",
    educationSystem: "baccalaureate",
    nameAr: "الصف الأول الثانوي — بكالوريا (التمهيدية)",
    shortNameAr: "أولى بكالوريا (التمهيدية)",
    totalMarks: null,
    hasBranchSelection: false,
    commonGraded: [
      { code: "ARABIC", nameAr: "اللغة العربية", isGraded: true, marks: null, passThresholdPct: null },
      { code: "ENGLISH_1", nameAr: "اللغة الأجنبية الأولى", isGraded: true, marks: null, passThresholdPct: null },
      { code: "HISTORY", nameAr: "التاريخ المصري", isGraded: true, marks: null, passThresholdPct: null },
      { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: null, passThresholdPct: null },
      { code: "INTEGRATED_SCIENCE", nameAr: "العلوم المتكاملة", isGraded: true, marks: null, passThresholdPct: null },
      { code: "PHILOSOPHY_LOGIC", nameAr: "الفلسفة والمنطق", isGraded: true, marks: null, passThresholdPct: null },
    ],
    commonNonGraded: [
      NON_GRADED_RELIGION,
      ...SEC_LANG2_NON_GRADED,
      { code: "PROGRAMMING_AI", nameAr: "البرمجة والذكاء الاصطناعي", isGraded: false, marks: null, passThresholdPct: 50 },
      NON_GRADED_PE,
    ],
    tracks: [],
  },
  {
    code: "SEC_2_BACC",
    sortOrder: 14,
    stageCode: "secondary",
    educationSystem: "baccalaureate",
    nameAr: "الصف الثاني الثانوي (نظام البكالوريا)",
    shortNameAr: "تانية بكالوريا",
    totalMarks: 400,
    hasBranchSelection: true,
    commonGraded: [
      { code: "ARABIC_LANG", nameAr: "اللغة العربية", isGraded: true, marks: 100, passThresholdPct: null },
      { code: "ENGLISH_LANG", nameAr: "اللغة الأجنبية الأولى", isGraded: true, marks: 100, passThresholdPct: null },
      { code: "HISTORY", nameAr: "التاريخ المصري", isGraded: true, marks: 100, passThresholdPct: null },
    ],
    commonNonGraded: [
      { code: "FINANCIAL_LITERACY", nameAr: "الثقافة المالية", isGraded: false, marks: null, passThresholdPct: 50 },
      NON_GRADED_PE,
    ],
    tracks: [
      {
        code: "MED_TRACK",
        nameAr: "مسار الطب وعلوم الحياة",
        exclusiveElectiveCount: 1,
        subjects: [
          { code: "PHYSICS", nameAr: "الفيزياء", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "MATHEMATICS", nameAr: "الرياضيات", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "ENG_TRACK",
        nameAr: "مسار الهندسة وعلوم الحاسب",
        exclusiveElectiveCount: 1,
        subjects: [
          { code: "CHEMISTRY", nameAr: "الكيمياء", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "PROGRAMMING", nameAr: "البرمجة والذكاء الاصطناعي", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "BUS_TRACK",
        nameAr: "مسار الأعمال",
        exclusiveElectiveCount: 1,
        subjects: [
          { code: "ACCOUNTING", nameAr: "المحاسبة", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "BUSINESS_ADMIN", nameAr: "إدارة الأعمال", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "ART_TRACK",
        nameAr: "مسار الآداب والفنون",
        exclusiveElectiveCount: 1,
        subjects: [
          { code: "PSYCHOLOGY", nameAr: "علم النفس", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "SECOND_LANG", nameAr: "اللغة الأجنبية الثانية (فرنسية / ألمانية / إيطالية)", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
    ],
  },
  {
    code: "SEC_3_BACC",
    sortOrder: 15,
    stageCode: "secondary",
    educationSystem: "baccalaureate",
    nameAr: "الصف الثالث الثانوي — بكالوريا",
    shortNameAr: "تالتة بكالوريا",
    totalMarks: 200,
    hasBranchSelection: true,
    commonGraded: [],
    commonNonGraded: [NON_GRADED_RELIGION, NON_GRADED_PE],
    tracks: [
      {
        code: "MED_TRACK",
        nameAr: "مسار الطب وعلوم الحياة",
        subjects: [
          { code: "BIOLOGY_ADV", nameAr: "الأحياء (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "CHEMISTRY_ADV", nameAr: "الكيمياء (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "ENG_TRACK",
        nameAr: "مسار الهندسة وعلوم الحاسب",
        subjects: [
          { code: "MATH_ADV", nameAr: "الرياضيات (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "PHYSICS_ADV", nameAr: "الفيزياء (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "BUS_TRACK",
        nameAr: "مسار الأعمال",
        subjects: [
          { code: "ECONOMICS_ADV", nameAr: "الاقتصاد (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "MATH", nameAr: "الرياضيات", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
      {
        code: "ART_TRACK",
        nameAr: "مسار الآداب والفنون",
        subjects: [
          { code: "GEOGRAPHY_ADV", nameAr: "الجغرافيا (مستوى رفيع)", isGraded: true, marks: 100, passThresholdPct: null },
          { code: "STATISTICS", nameAr: "الإحصاء", isGraded: true, marks: 100, passThresholdPct: null },
        ],
      },
    ],
  },
];

export function getGradeCurriculumSpec(code?: string | null): OfficialGradeCurriculumSpec | undefined {
  if (!code) return undefined;
  return OFFICIAL_K12_CURRICULUM.find((g) => g.code === code);
}

export function isBranchingGradeCode(code?: string | null): boolean {
  return Boolean(getGradeCurriculumSpec(code)?.hasBranchSelection);
}

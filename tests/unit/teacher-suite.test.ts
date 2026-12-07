import { describe, expect, it } from "vitest";
import {
  OFFICIAL_TEACHER_SUBJECTS,
  computeQuizStats,
  createBookletSchema,
  createQuizSchema,
  teacherTeachingProfileSchema,
} from "@/domain/teacher/catalog";

describe("Teacher Suite Domain Rules & Public Arabic MOE Compliance", () => {
  it("keeps subject catalog strictly aligned with Public Arabic MOE and zero Azhar/Languages terms", () => {
    const joined = OFFICIAL_TEACHER_SUBJECTS.map((s) => s.nameAr).join(" ");
    expect(joined).toContain("اللغة العربية");
    expect(joined).toContain("الفيزياء");
    expect(joined).toContain("البرمجة والذكاء الاصطناعي");
    expect(joined).toContain("المحاسبة");
    expect(joined).not.toContain("Connect Plus");
    expect(joined).not.toContain("ماث");
    expect(joined).not.toContain("ساينس");
    expect(joined).not.toContain("فقه");
    expect(joined).not.toContain("قرآن");
    expect(joined).not.toContain("توحيد");
  });

  it("enforces HTTPS URLs and valid K-12 grades on createBookletSchema", () => {
    const valid = createBookletSchema.safeParse({
      titleAr: "مذكرة مراجعة الفيزياء",
      gradeCode: "SEC_2_BACC",
      subjectNameAr: "الفيزياء",
      fileUrl: "https://drive.google.com/file/d/example/view",
      pagesCount: "32",
    });
    expect(valid.success).toBe(true);

    expect(
      createBookletSchema.safeParse({
        titleAr: "مذكرة",
        gradeCode: "SEC_2_BACC",
        subjectNameAr: "الفيزياء",
        fileUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);

    expect(
      createBookletSchema.safeParse({
        titleAr: "مذكرة",
        gradeCode: "SEC_2_BACC",
        subjectNameAr: "الفيزياء",
        fileUrl: "http://example.com/notes.pdf",
      }).success
    ).toBe(false);

    expect(
      createBookletSchema.safeParse({
        titleAr: "مذكرة",
        gradeCode: "INVALID_AZHAR",
        subjectNameAr: "الفيزياء",
        fileUrl: "https://example.com/notes.pdf",
      }).success
    ).toBe(false);
  });

  it("validates MCQ question options bounds and correctOptionIndex range on createQuizSchema", () => {
    const valid = createQuizSchema.safeParse({
      titleAr: "اختبار وحدة الميكانيكا",
      gradeCode: "SEC_1_GEN",
      subjectNameAr: "العلوم المتكاملة",
      durationMinutes: 20,
      passPercent: 60,
      questions: [
        {
          questionAr: "وحدة قياس القوة هي:",
          optionsAr: ["النيوتن", "الجول", "الواط"],
          correctOptionIndex: 0,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const outOfRange = createQuizSchema.safeParse({
      titleAr: "اختبار",
      gradeCode: "SEC_1_GEN",
      subjectNameAr: "العلوم المتكاملة",
      questions: [
        {
          questionAr: "سؤال تجريبي",
          optionsAr: ["أ", "ب"],
          correctOptionIndex: 2,
        },
      ],
    });
    expect(outOfRange.success).toBe(false);
  });

  it("computes accurate quiz attempt statistics including empty arrays", () => {
    expect(computeQuizStats([])).toEqual({
      attemptsCount: 0,
      averagePercent: 0,
      passRatePercent: 0,
      bestPercent: 0,
    });

    expect(
      computeQuizStats([
        { percentage: 100, passed: true },
        { percentage: 60, passed: true },
        { percentage: 30, passed: false },
      ])
    ).toEqual({
      attemptsCount: 3,
      averagePercent: 63.3,
      passRatePercent: 67,
      bestPercent: 100,
    });
  });

  it("validates optional Egyptian WhatsApp format cleanly on teacherTeachingProfileSchema", () => {
    expect(
      teacherTeachingProfileSchema.safeParse({
        teachingSubjects: ["الفيزياء", "الرياضيات"],
        teachingGrades: ["SEC_2_BACC", "SEC_3_GEN"],
        whatsappPhone: "",
      }).success
    ).toBe(true);

    expect(
      teacherTeachingProfileSchema.safeParse({
        teachingSubjects: ["الفيزياء"],
        teachingGrades: ["SEC_2_BACC"],
        whatsappPhone: "12345",
      }).success
    ).toBe(false);
  });
});

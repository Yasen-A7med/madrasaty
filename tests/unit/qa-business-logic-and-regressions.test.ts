import { describe, expect, it } from "vitest";
import {
  canAdministerSchool,
  EXCLUSIVE_SUPER_ADMIN_EMAIL,
  isVerifiedSuperAdmin,
} from "@/application/auth/guards";
import {
  evaluateCatalogEligibility,
  evaluateStudentSubjectEligibility,
  getEligibleSubjectIds,
} from "@/domain/academic/eligibility";
import {
  ELECTIVE_GROUPS,
  type AcademicTrack,
  type StudentEnrollment,
  type Subject,
  type TrackSubjectRule,
} from "@/domain/academic/schemas";
import {
  computeCairoRecurringSchedule,
  computeDurationMinutes,
  computeOccupiedRange,
  doBufferedSessionsOverlap,
  doHalfOpenIntervalsOverlap,
  doStudentSessionsOverlap,
  findNextFreeSessionSlot,
  findOverlappingSessions,
} from "@/domain/booking/time-slots";
import {
  canAccessSessionMeetingLink,
  HALL_CAPACITY_MAX,
  HALL_CAPACITY_MIN,
  isBlockingSessionForHallDeactivation,
  validateHallReallocation,
} from "@/domain/halls/rules";
import {
  filterGlobalLectures,
  getSubjectsForSelectedTrack,
  SECRET_LECTURE_MIN_PASSWORD_LENGTH,
} from "@/domain/lectures/filters";
import { matchesArabicQuery, normalizeArabicSearchText } from "@/lib/arabic-search";
import { buildUtf8BomCsv, escapeCsvCell } from "@/lib/csv";
import {
  formatArabicNumber,
  formatCairoDate,
  formatCairoDayKey,
  formatCairoTime,
  formatDurationAr,
  formatSeatOccupancyAr,
  getSubjectTypeLabel,
} from "@/lib/formatters";
import { resolveServerRequestOrigin } from "@/lib/auth-origin";
import { formatLectureDurationAr, resolveExternalVideoEmbed } from "@/lib/lecture-media";
import { buildTopNavbarLinks } from "@/lib/navbar";

const SCHOOL_A = "11111111-1111-4111-8111-111111111111";
const SCHOOL_B = "22222222-2222-4222-8222-222222222222";
const GRADE_BACC = "33333333-3333-4333-8333-333333333333";
const GRADE_OTHER = "33333333-3333-4333-8333-333333333399";

const TRACKS: Record<"ENG" | "MED" | "BUS" | "ART", AcademicTrack> = {
  ENG: {
    id: "44444444-4444-4444-8444-444444444401",
    schoolId: SCHOOL_A,
    gradeId: GRADE_BACC,
    code: "ENG_TRACK",
    nameAr: "مسار الهندسة وعلوم الحاسب",
    isActive: true,
  },
  MED: {
    id: "44444444-4444-4444-8444-444444444402",
    schoolId: SCHOOL_A,
    gradeId: GRADE_BACC,
    code: "MED_TRACK",
    nameAr: "مسار الطب وعلوم الحياة",
    isActive: true,
  },
  BUS: {
    id: "44444444-4444-4444-8444-444444444403",
    schoolId: SCHOOL_A,
    gradeId: GRADE_BACC,
    code: "BUS_TRACK",
    nameAr: "مسار الأعمال",
    isActive: true,
  },
  ART: {
    id: "44444444-4444-4444-8444-444444444404",
    schoolId: SCHOOL_A,
    gradeId: GRADE_BACC,
    code: "ART_TRACK",
    nameAr: "مسار الآداب والفنون",
    isActive: true,
  },
};

function makeSubject(
  suffix: string,
  code: string,
  nameAr: string,
  category: Subject["category"],
  overrides: Partial<Subject> = {}
): Subject {
  return {
    id: `55555555-5555-4555-8555-5555555555${suffix}`,
    schoolId: SCHOOL_A,
    gradeId: GRADE_BACC,
    code,
    nameAr,
    category,
    isActive: true,
    ...overrides,
  };
}

// Complete Official 2026/2027 2nd Secondary Baccalaureate Catalog (15 active subjects)
const CATALOG_SUBJECTS = {
  arabic: makeSubject("01", "ARABIC_LANG", "اللغة العربية", "COMMON"),
  english: makeSubject("02", "ENGLISH_LANG", "اللغة الأجنبية الأولى", "COMMON"),
  history: makeSubject("03", "HISTORY", "التاريخ المصري", "COMMON"),
  finLit: makeSubject("04", "FINANCIAL_LITERACY", "الثقافة المالية", "COMMON"),
  physEd: makeSubject("05", "PHYSICAL_EDUCATION", "التربية الرياضية", "COMMON"),
  prog: makeSubject("06", "PROGRAMMING_CS", "البرمجة والذكاء الاصطناعي", "TRACK_ELECTIVE"),
  chem: makeSubject("07", "CHEMISTRY", "الكيمياء", "TRACK_ELECTIVE"),
  math: makeSubject("08", "MATHEMATICS", "الرياضيات", "TRACK_ELECTIVE"),
  phys: makeSubject("09", "PHYSICS", "الفيزياء", "TRACK_ELECTIVE"),
  busAdmin: makeSubject("10", "BUSINESS_ADMIN", "إدارة الأعمال", "TRACK_ELECTIVE"),
  acct: makeSubject("11", "ACCOUNTING", "المحاسبة", "TRACK_ELECTIVE"),
  psych: makeSubject("12", "PSYCHOLOGY", "علم النفس", "TRACK_ELECTIVE"),
  fr: makeSubject("13", "SECOND_LANG_FR", "اللغة الفرنسية", "TRACK_ELECTIVE"),
  de: makeSubject("14", "SECOND_LANG_DE", "اللغة الألمانية", "TRACK_ELECTIVE"),
  it: makeSubject("15", "SECOND_LANG_IT", "اللغة الإيطالية", "TRACK_ELECTIVE"),
};

const ALL_SUBJECTS = Object.values(CATALOG_SUBJECTS);

const TRACK_RULES: readonly TrackSubjectRule[] = [
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ENG.id, subjectId: CATALOG_SUBJECTS.prog.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ENG.id, subjectId: CATALOG_SUBJECTS.chem.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.MED.id, subjectId: CATALOG_SUBJECTS.math.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.MED.id, subjectId: CATALOG_SUBJECTS.phys.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.BUS.id, subjectId: CATALOG_SUBJECTS.busAdmin.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.BUS.id, subjectId: CATALOG_SUBJECTS.acct.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ART.id, subjectId: CATALOG_SUBJECTS.psych.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.TRACK_SPEC },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ART.id, subjectId: CATALOG_SUBJECTS.fr.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.SECOND_LANG },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ART.id, subjectId: CATALOG_SUBJECTS.de.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.SECOND_LANG },
  { schoolId: SCHOOL_A, gradeId: GRADE_BACC, trackId: TRACKS.ART.id, subjectId: CATALOG_SUBJECTS.it.id, isElective: true, electiveGroup: ELECTIVE_GROUPS.SECOND_LANG },
];

function makeEnrollment(track: AcademicTrack, chosenSubjectId: string | null): StudentEnrollment {
  return {
    id: "66666666-6666-4666-8666-666666666601",
    schoolId: SCHOOL_A,
    studentId: "77777777-7777-4777-8777-777777777701",
    gradeId: GRADE_BACC,
    trackId: track.id,
    secondLanguageSubjectId: chosenSubjectId,
    selectedElectives: chosenSubjectId
      ? {
          [ELECTIVE_GROUPS.TRACK_SPEC]: chosenSubjectId,
          [ELECTIVE_GROUPS.SECOND_LANG]: chosenSubjectId,
        }
      : {},
    isActive: true,
  };
}

describe("Workstream 1 — BR-01 & BR-02: Official 2026/2027 Baccalaureate Eligibility Matrix", () => {
  it("grants every track student exactly 6 active subjects: 3 shared graded + 2 non-graded + 1 chosen specialization", () => {
    const cases: Array<{ track: AcademicTrack; chosen: Subject; rejectedPeer: Subject; otherTrack: Subject }> = [
      { track: TRACKS.ENG, chosen: CATALOG_SUBJECTS.prog, rejectedPeer: CATALOG_SUBJECTS.chem, otherTrack: CATALOG_SUBJECTS.phys },
      { track: TRACKS.MED, chosen: CATALOG_SUBJECTS.phys, rejectedPeer: CATALOG_SUBJECTS.math, otherTrack: CATALOG_SUBJECTS.chem },
      { track: TRACKS.BUS, chosen: CATALOG_SUBJECTS.acct, rejectedPeer: CATALOG_SUBJECTS.busAdmin, otherTrack: CATALOG_SUBJECTS.prog },
      { track: TRACKS.ART, chosen: CATALOG_SUBJECTS.fr, rejectedPeer: CATALOG_SUBJECTS.psych, otherTrack: CATALOG_SUBJECTS.acct },
    ];

    for (const c of cases) {
      const enrollment = makeEnrollment(c.track, c.chosen.id);
      const eligibleIds = getEligibleSubjectIds({
        enrollment,
        subjects: ALL_SUBJECTS,
        trackSubjectRules: TRACK_RULES,
        track: c.track,
      });

      // Exact hand-computed count: 5 common (3 graded + 2 non-graded) + 1 chosen specialized elective = 6
      expect(eligibleIds).toHaveLength(6);
      expect(eligibleIds).toContain(CATALOG_SUBJECTS.arabic.id);
      expect(eligibleIds).toContain(CATALOG_SUBJECTS.english.id);
      expect(eligibleIds).toContain(CATALOG_SUBJECTS.history.id);
      expect(eligibleIds).toContain(CATALOG_SUBJECTS.finLit.id);
      expect(eligibleIds).toContain(CATALOG_SUBJECTS.physEd.id);
      expect(eligibleIds).toContain(c.chosen.id);
      expect(eligibleIds).not.toContain(c.rejectedPeer.id);
      expect(eligibleIds).not.toContain(c.otherTrack.id);
    }
  });

  it("denies eligibility on every negative boundary: inactive enrollment/track/subject, tenant/grade/track mismatch, missing elective", () => {
    const baseEnrollment = makeEnrollment(TRACKS.ENG, CATALOG_SUBJECTS.prog.id);

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: { ...baseEnrollment, isActive: false },
        subject: CATALOG_SUBJECTS.arabic,
        trackSubjectRules: TRACK_RULES,
      }).reasonCode
    ).toBe("ENROLLMENT_INACTIVE");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: baseEnrollment,
        subject: { ...CATALOG_SUBJECTS.prog, isActive: false },
        trackSubjectRules: TRACK_RULES,
      }).reasonCode
    ).toBe("SUBJECT_INACTIVE");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: baseEnrollment,
        subject: { ...CATALOG_SUBJECTS.arabic, schoolId: SCHOOL_B },
        trackSubjectRules: TRACK_RULES,
      }).reasonCode
    ).toBe("TENANT_MISMATCH");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: baseEnrollment,
        subject: { ...CATALOG_SUBJECTS.arabic, gradeId: GRADE_OTHER },
        trackSubjectRules: TRACK_RULES,
      }).reasonCode
    ).toBe("GRADE_MISMATCH");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: baseEnrollment,
        subject: CATALOG_SUBJECTS.arabic,
        trackSubjectRules: TRACK_RULES,
        track: { ...TRACKS.ENG, isActive: false },
      }).reasonCode
    ).toBe("TRACK_INACTIVE");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: baseEnrollment,
        subject: CATALOG_SUBJECTS.arabic,
        trackSubjectRules: TRACK_RULES,
        track: TRACKS.MED,
      }).reasonCode
    ).toBe("TRACK_MISMATCH");

    expect(
      evaluateStudentSubjectEligibility({
        enrollment: makeEnrollment(TRACKS.ENG, null),
        subject: CATALOG_SUBJECTS.prog,
        trackSubjectRules: TRACK_RULES,
      }).reasonCode
    ).toBe("ELECTIVE_NOT_SELECTED");

    const catalogResults = evaluateCatalogEligibility({
      enrollment: baseEnrollment,
      subjects: [CATALOG_SUBJECTS.chem, CATALOG_SUBJECTS.phys],
      trackSubjectRules: TRACK_RULES,
    });
    expect(catalogResults[0]?.decision.reasonCode).toBe("ELECTIVE_MISMATCH");
    expect(catalogResults[1]?.decision.reasonCode).toBe("TRACK_SUBJECT_NOT_ALLOWED");
  });
});

describe("Workstream 1 & 3 — BR-03: Time-Slot Half-Open Boundaries, Midnight & Cairo Formatting", () => {
  it("treats exact touching boundaries [start, end + buffer) as non-overlapping and 1ms intrusion as overlapping", () => {
    const a = {
      startsAt: "2026-12-10T10:00:00.000Z",
      endsAt: "2026-12-10T11:00:00.000Z",
      bufferMinutes: 15,
    };
    const touching = {
      startsAt: "2026-12-10T11:15:00.000Z",
      endsAt: "2026-12-10T12:15:00.000Z",
      bufferMinutes: 15,
    };
    const intrude1ms = {
      startsAt: "2026-12-10T11:14:59.999Z",
      endsAt: "2026-12-10T12:15:00.000Z",
      bufferMinutes: 15,
    };

    expect(doBufferedSessionsOverlap(a, touching)).toBe(false);
    expect(doBufferedSessionsOverlap(a, intrude1ms)).toBe(true);
    expect(doHalfOpenIntervalsOverlap(0, 100, 100, 200)).toBe(false);
    expect(doHalfOpenIntervalsOverlap(0, 100, 99, 200)).toBe(true);
    expect(
      doStudentSessionsOverlap(
        { startsAt: "2026-12-10T10:00:00Z", endsAt: "2026-12-10T11:00:00Z" },
        { startsAt: "2026-12-10T11:00:00Z", endsAt: "2026-12-10T12:00:00Z" },
        0
      )
    ).toBe(false);
  });

  it("rejects invalid intervals, equal start/end, negative/non-finite buffers, and ignores self-id", () => {
    expect(() =>
      computeOccupiedRange({ startsAt: "not-a-date", endsAt: "2026-12-10T11:00:00Z" }, 0)
    ).toThrow();
    expect(() =>
      computeOccupiedRange(
        { startsAt: "2026-12-10T11:00:00Z", endsAt: "2026-12-10T11:00:00Z" },
        0
      )
    ).toThrow();
    expect(() =>
      computeOccupiedRange(
        { startsAt: "2026-12-10T12:00:00Z", endsAt: "2026-12-10T11:00:00Z" },
        0
      )
    ).toThrow();
    expect(() =>
      computeOccupiedRange(
        { startsAt: "2026-12-10T10:00:00Z", endsAt: "2026-12-10T11:00:00Z" },
        -1
      )
    ).toThrow();
    expect(() =>
      computeOccupiedRange(
        { startsAt: "2026-12-10T10:00:00Z", endsAt: "2026-12-10T11:00:00Z" },
        Number.NaN
      )
    ).toThrow();

    const selfSlot = {
      id: "sess-1",
      startsAt: "2026-12-10T10:00:00Z",
      endsAt: "2026-12-10T11:00:00Z",
      bufferMinutes: 15,
    };
    expect(findOverlappingSessions(selfSlot, [selfSlot])).toHaveLength(0);
    expect(computeDurationMinutes(selfSlot)).toBe(60);
  });

  it("formats Cairo midnight boundaries, unlimited capacity, and official Baccalaureate subject labels accurately", () => {
    // 22:30 UTC in December (Cairo UTC+2) is 00:30 NEXT calendar day in Cairo!
    expect(formatCairoDayKey("2026-12-31T22:30:00.000Z")).toBe("2027-01-01");
    expect(formatCairoDayKey("2026-12-31T21:59:59.000Z")).toBe("2026-12-31");
    expect(formatCairoTime("2026-12-31T22:30:00.000Z", { hour12: false })).toBe("00:30");
    expect(formatCairoDate("2028-02-29T12:00:00.000Z", { locale: "en-GB" })).toContain("2028");
    expect(formatArabicNumber(400)).toBe("400");
    expect(formatSeatOccupancyAr(45, null)).toContain("سعة مفتوحة");
    expect(formatSeatOccupancyAr(65, 60)).toContain("متبقي 0 مقعد من 60");
    expect(formatDurationAr(60)).toBe("ساعة واحدة");
    expect(formatDurationAr(120)).toBe("ساعتان");
    expect(formatLectureDurationAr(0)).toBe("غير محددة");
    expect(formatLectureDurationAr(-5)).toBe("غير محددة");

    // QA-BUG-04 regression: track_elective covers ALL track specialization choices, not only second languages
    expect(getSubjectTypeLabel("track_elective", "ar")).not.toBe("لغة ثانية");
    expect(getSubjectTypeLabel("track_elective", "ar")).toContain("تخصص");
  });
});

describe("Workstream 1 & 3 — BR-08 & QA-BUG-01: Video Embed URL Allowlist & SSRF Boundaries", () => {
  it("resolves all supported educational video providers cleanly while blocking unsafe network targets", () => {
    expect(resolveExternalVideoEmbed("https://youtu.be/dQw4w9WgXcQ")?.src).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
    );
    expect(resolveExternalVideoEmbed("https://www.youtube.com/shorts/abcDEF12345")?.provider).toBe("youtube");
    expect(resolveExternalVideoEmbed("https://vimeo.com/123456789")?.src).toBe(
      "https://player.vimeo.com/video/123456789"
    );
    expect(
      resolveExternalVideoEmbed("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing")?.src
    ).toBe("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview");
    expect(resolveExternalVideoEmbed("https://dai.ly/x8abc12")?.src).toBe(
      "https://www.dailymotion.com/embed/video/x8abc12"
    );
    expect(resolveExternalVideoEmbed("https://www.loom.com/share/0123456789abcdef01234567")?.provider).toBe("loom");
    expect(resolveExternalVideoEmbed("https://iframe.mediadelivery.net/embed/123/abc")?.provider).toBe("bunny");

    // QA-BUG-01 regression: legitimate public hostnames starting with "fc" or "fd" MUST NOT be mistaken for IPv6 ULA!
    expect(resolveExternalVideoEmbed("https://fcdn.example.com/physics-lesson.mp4")?.kind).toBe("video");
    expect(resolveExternalVideoEmbed("https://fd-media.madrasaty.edu/arabic.webm")?.kind).toBe("video");

    // True IPv6 loopback / link-local / ULA & private IPv4 MUST remain blocked
    expect(resolveExternalVideoEmbed("https://[::1]/secret.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://[fc00::1]/secret.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://[fd12:3456::1]/secret.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://[fe80::1]/secret.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://10.0.0.1/internal.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://172.16.0.5/internal.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://172.31.255.254/internal.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("javascript:alert(1)")).toBeNull();
  });
});

describe("Workstream 1 — BR-10 & QA-BUG-11: Role x Action Guards & Single-Active Navbar Highlight", () => {
  it("enforces complete Role x Action authorization matrix across all roles and inactive accounts", () => {
    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        email: `  ${EXCLUSIVE_SUPER_ADMIN_EMAIL.toUpperCase()}  `,
        is_active: true,
      })
    ).toBe(true);
    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        email: EXCLUSIVE_SUPER_ADMIN_EMAIL,
        is_active: false,
      })
    ).toBe(false);
    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        email: "attacker@gmail.com",
        is_active: true,
      })
    ).toBe(false);

    expect(canAdministerSchool({ role: "school_admin", school_id: SCHOOL_A, is_active: true }, SCHOOL_A)).toBe(true);
    expect(canAdministerSchool({ role: "school_admin", school_id: SCHOOL_A, is_active: true }, SCHOOL_B)).toBe(false);
    expect(canAdministerSchool({ role: "school_admin", school_id: SCHOOL_A, is_active: false }, SCHOOL_A)).toBe(false);
    expect(canAdministerSchool({ role: "teacher", school_id: SCHOOL_A, is_active: true }, SCHOOL_A)).toBe(false);
    expect(canAdministerSchool({ role: "student", school_id: SCHOOL_A, is_active: true }, SCHOOL_A)).toBe(false);
    expect(canAdministerSchool(null, SCHOOL_A)).toBe(false);
  });

  it("highlights strictly ONE active tab on nested sibling routes (QA-BUG-11 regression)", () => {
    const studentScheduleLinks = buildTopNavbarLinks(
      { role: "student", schoolSlug: "cairo-bacc" },
      "/s/cairo-bacc/student/schedule"
    );
    expect(studentScheduleLinks.filter((l) => l.active).map((l) => l.href)).toEqual([
      "/s/cairo-bacc/student/schedule",
    ]);

    const superAdminSchoolsLinks = buildTopNavbarLinks(
      { role: "super_admin", isSuperAdmin: true },
      "/super-admin/schools"
    );
    expect(superAdminSchoolsLinks.filter((l) => l.active).map((l) => l.href)).toEqual([
      "/super-admin/schools",
    ]);

    const schoolAdminTeachersLinks = buildTopNavbarLinks(
      { role: "school_admin", schoolSlug: "cairo-bacc" },
      "/s/cairo-bacc/admin/teachers"
    );
    expect(schoolAdminTeachersLinks.filter((l) => l.active).map((l) => l.href)).toEqual([
      "/s/cairo-bacc/admin/teachers",
    ]);
  });
});

describe("SEC-12 — Session Meeting Links Isolation Policy (session_meeting_links RLS Mirror)", () => {
  const TEACHER_A = "aaaa1111-1111-4111-8111-111111111111";
  const TEACHER_B = "aaaa2222-2222-4222-8222-222222222222";
  const STUDENT_A = "bbbb1111-1111-4111-8111-111111111111";
  const ADMIN_A = "cccc1111-1111-4111-8111-111111111111";
  const SUPER_ID = "dddd1111-1111-4111-8111-111111111111";

  it("grants meeting_url strictly to super_admin, same-school admin, owning teacher, or confirmed/checked_in student", () => {
    // Allowed principals
    expect(
      canAccessSessionMeetingLink({
        viewerUserId: SUPER_ID,
        viewerRole: "super_admin",
        viewerSchoolId: null,
        viewerIsSuperAdmin: true,
        sessionSchoolId: SCHOOL_A,
        sessionTeacherId: TEACHER_A,
        viewerBookingStatus: null,
      })
    ).toBe(true);

    expect(
      canAccessSessionMeetingLink({
        viewerUserId: ADMIN_A,
        viewerRole: "school_admin",
        viewerSchoolId: SCHOOL_A,
        viewerIsSuperAdmin: false,
        sessionSchoolId: SCHOOL_A,
        sessionTeacherId: TEACHER_A,
        viewerBookingStatus: null,
      })
    ).toBe(true);

    expect(
      canAccessSessionMeetingLink({
        viewerUserId: TEACHER_A,
        viewerRole: "teacher",
        viewerSchoolId: SCHOOL_A,
        viewerIsSuperAdmin: false,
        sessionSchoolId: SCHOOL_A,
        sessionTeacherId: TEACHER_A,
        viewerBookingStatus: null,
      })
    ).toBe(true);

    expect(
      canAccessSessionMeetingLink({
        viewerUserId: STUDENT_A,
        viewerRole: "student",
        viewerSchoolId: SCHOOL_A,
        viewerIsSuperAdmin: false,
        sessionSchoolId: SCHOOL_A,
        sessionTeacherId: TEACHER_A,
        viewerBookingStatus: "confirmed",
      })
    ).toBe(true);

    expect(
      canAccessSessionMeetingLink({
        viewerUserId: STUDENT_A,
        viewerRole: "student",
        viewerSchoolId: SCHOOL_A,
        viewerIsSuperAdmin: false,
        sessionSchoolId: SCHOOL_A,
        sessionTeacherId: TEACHER_A,
        viewerBookingStatus: "checked_in",
      })
    ).toBe(true);

    // Denied principals (SEC-12 exploit scenarios)
    for (const deniedCase of [
      { label: "unbooked same-school student", viewerUserId: STUDENT_A, viewerRole: "student" as const, viewerSchoolId: SCHOOL_A, booking: null },
      { label: "waitlisted same-school student", viewerUserId: STUDENT_A, viewerRole: "student" as const, viewerSchoolId: SCHOOL_A, booking: "waitlisted" as const },
      { label: "cancelled same-school student", viewerUserId: STUDENT_A, viewerRole: "student" as const, viewerSchoolId: SCHOOL_A, booking: "cancelled_by_student" as const },
      { label: "other teacher in same school", viewerUserId: TEACHER_B, viewerRole: "teacher" as const, viewerSchoolId: SCHOOL_A, booking: null },
      { label: "admin from different school", viewerUserId: ADMIN_A, viewerRole: "school_admin" as const, viewerSchoolId: SCHOOL_B, booking: null },
      { label: "unauthenticated guest", viewerUserId: null, viewerRole: null, viewerSchoolId: null, booking: null },
    ]) {
      expect(
        canAccessSessionMeetingLink({
          viewerUserId: deniedCase.viewerUserId,
          viewerRole: deniedCase.viewerRole,
          viewerSchoolId: deniedCase.viewerSchoolId,
          viewerIsSuperAdmin: false,
          sessionSchoolId: SCHOOL_A,
          sessionTeacherId: TEACHER_A,
          viewerBookingStatus: deniedCase.booking,
        }),
        `Denied principal must not see meeting_url: ${deniedCase.label}`
      ).toBe(false);
    }
  });
});

describe("QA-BUG-02 — Hall Capacity Bounds, Deactivation Guard & Reallocation Invariants", () => {
  it("matches Postgres hall capacity bounds [10, 500] and blocks deactivating halls with scheduled, full, or ongoing sessions", () => {
    expect(HALL_CAPACITY_MIN).toBe(10);
    expect(HALL_CAPACITY_MAX).toBe(500);

    const nowMs = Date.parse("2026-12-10T10:30:00.000Z");
    expect(
      isBlockingSessionForHallDeactivation(
        { status: "full", endsAt: "2026-12-10T11:30:00.000Z" },
        nowMs
      )
    ).toBe(true);
    expect(
      isBlockingSessionForHallDeactivation(
        { status: "ongoing", endsAt: "2026-12-10T11:00:00.000Z" },
        nowMs
      )
    ).toBe(true);
    expect(
      isBlockingSessionForHallDeactivation(
        { status: "scheduled", endsAt: "2026-12-10T10:30:00.000Z" },
        nowMs
      )
    ).toBe(false);
    expect(
      isBlockingSessionForHallDeactivation(
        { status: "cancelled", endsAt: "2026-12-10T12:00:00.000Z" },
        nowMs
      )
    ).toBe(false);
  });

  it("validates reallocation capacity overflow, online session rejection, and automatic full/scheduled transitions", () => {
    expect(
      validateHallReallocation(
        { status: "scheduled", deliveryMode: "online", maxCapacity: null, bookedSeatsCount: 20 },
        { status: "active", maxCapacity: 60 }
      ).ok
    ).toBe(false);

    expect(
      validateHallReallocation(
        { status: "full", deliveryMode: "in_person", maxCapacity: 60, bookedSeatsCount: 60 },
        { status: "active", maxCapacity: 35 }
      ).ok
    ).toBe(false);

    const exactFit = validateHallReallocation(
      { status: "scheduled", deliveryMode: "in_person", maxCapacity: 60, bookedSeatsCount: 40 },
      { status: "active", maxCapacity: 40 }
    );
    expect(exactFit).toEqual({
      ok: true,
      nextMaxCapacity: 40,
      nextStatus: "full",
    });

    const expanded = validateHallReallocation(
      { status: "full", deliveryMode: "in_person", maxCapacity: 40, bookedSeatsCount: 40 },
      { status: "active", maxCapacity: 80 }
    );
    expect(expanded).toEqual({
      ok: true,
      nextMaxCapacity: 40,
      nextStatus: "full",
    });
  });
});

describe("QA-BUG-06 — Cairo DST-Safe Recurring Series & Zero-Buffer Teacher Conflict Recovery", () => {
  it("preserves Cairo wall-clock time across Egypt DST transition and computes exact Cairo day/endsOn", () => {
    // 2026-12-31T22:30:00Z is 2027-01-01 00:30 Cairo (Friday, dayOfWeek = 5)
    const midnightSeries = computeCairoRecurringSchedule("2026-12-31T22:30:00.000Z", 60, 4);
    expect(midnightSeries.dayOfWeek).toBe(5);
    expect(midnightSeries.startTime).toBe("00:30:00");
    expect(midnightSeries.startsOn).toBe("2027-01-01");
    expect(midnightSeries.endsOn).toBe("2027-01-22");
    expect(midnightSeries.occurrences).toHaveLength(4);

    // Crossing April Egypt DST transition (last Friday of April): wall-clock 16:00 Cairo stays 16:00 Cairo!
    const dstSeries = computeCairoRecurringSchedule("2026-04-16T14:00:00.000Z", 90, 4);
    for (const occ of dstSeries.occurrences) {
      expect(formatCairoTime(occ.startsAtIso, { hour12: false })).toBe("16:00");
    }
  });

  it("allows back-to-back teacher recovery slots with 0 teacher buffer while enforcing hall turnover buffer", () => {
    const requestedStartMs = Date.parse("2026-12-10T10:00:00.000Z");
    const nextSlot = findNextFreeSessionSlot({
      requestedStartMs,
      durationMinutes: 60,
      hallBufferMinutes: 15,
      hallSessions: [
        {
          startsAt: "2026-12-10T10:00:00.000Z",
          endsAt: "2026-12-10T10:45:00.000Z",
          bufferMinutes: 15, // Occupied until 11:00:00Z
        },
      ],
      teacherSessions: [
        {
          startsAt: "2026-12-10T12:00:00.000Z",
          endsAt: "2026-12-10T13:00:00.000Z",
        },
      ],
    });
    // 11:00–12:00 fits cleanly before teacher's 12:00 session (0 teacher buffer)!
    expect(nextSlot).toBe("2026-12-10T11:00:00.000Z");
  });
});

describe("QA-BUG-05, QA-BUG-07, QA-BUG-09 & BR-11 — Secret Password Contract, Arabic Search, Track+Common Lectures & CSV Injection", () => {
  it("enforces unified 6-character minimum secret lecture password matching Postgres RPC", () => {
    expect(SECRET_LECTURE_MIN_PASSWORD_LENGTH).toBe(6);
  });

  it("matches Arabic orthography variants, Tashkeel diacritics, and Eastern numerals seamlessly", () => {
    expect(normalizeArabicSearchText("مَدْرَسَتِي القاهرة")).toBe("مدرستي القاهره");
    expect(matchesArabicQuery("مدرسة القاهرة الرسمية للبكالوريا", "القاهره")).toBe(true);
    expect(matchesArabicQuery("مسار الآداب والفنون", "الاداب")).toBe(true);
    expect(matchesArabicQuery("إدارة الأعمال", "اداره الاعمال")).toBe(true);
    expect(matchesArabicQuery("أحمد علي مصطفى", "احمد على مصطفي")).toBe(true);
    expect(matchesArabicQuery("01128209072", "٠١١٢٨٢٠٩٠٧٢")).toBe(true);
    expect(matchesArabicQuery("البرمجة والذكاء الاصطناعي", "الفيزياء")).toBe(false);
  });

  it("keeps shared mandatory core subjects visible when filtering global lectures by any Baccalaureate track", () => {
    const subjects = [
      { key: "اللغة العربية", nameAr: "اللغة العربية", trackCodes: [], isCommonSubject: true },
      { key: "البرمجة والذكاء الاصطناعي", nameAr: "البرمجة والذكاء الاصطناعي", trackCodes: ["ENG"], isCommonSubject: false },
      { key: "الفيزياء", nameAr: "الفيزياء", trackCodes: ["MED"], isCommonSubject: false },
    ];
    const engSubjects = getSubjectsForSelectedTrack(subjects, "ENG");
    expect(engSubjects.map((s) => s.key)).toEqual([
      "اللغة العربية",
      "البرمجة والذكاء الاصطناعي",
    ]);

    const lectures = [
      {
        titleAr: "مراجعة النحو الشاملة",
        schoolNameAr: "مدرسة القاهرة",
        subjectKey: "اللغة العربية",
        subjectNameAr: "اللغة العربية",
        teacherCode: "أحمد علي",
        trackCodes: [],
        isCommonSubject: true,
      },
      {
        titleAr: "مقدمة الذكاء الاصطناعي",
        schoolNameAr: "مدرسة القاهرة",
        subjectKey: "البرمجة والذكاء الاصطناعي",
        subjectNameAr: "البرمجة والذكاء الاصطناعي",
        teacherCode: "محمود حسن",
        trackCodes: ["ENG"],
        isCommonSubject: false,
      },
      {
        titleAr: "قوانين نيوتن",
        schoolNameAr: "مدرسة القاهرة",
        subjectKey: "الفيزياء",
        subjectNameAr: "الفيزياء",
        teacherCode: "إبراهيم سعيد",
        trackCodes: ["MED"],
        isCommonSubject: false,
      },
    ];

    const engVisible = filterGlobalLectures(lectures, {
      selectedTrack: "ENG",
      selectedSubject: "all",
      searchQuery: "",
    });
    expect(engVisible.map((l) => l.subjectKey)).toEqual([
      "اللغة العربية",
      "البرمجة والذكاء الاصطناعي",
    ]);

    const searchVisible = filterGlobalLectures(lectures, {
      selectedTrack: "ENG",
      selectedSubject: "all",
      searchQuery: "احمد على",
    });
    expect(searchVisible).toHaveLength(1);
    expect(searchVisible[0]?.subjectKey).toBe("اللغة العربية");
  });

  it("builds UTF-8 BOM CSV neutralizing Excel formula payloads including whitespace/control-char evasion", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("  +SUM(A1:A5)")).toBe("'  +SUM(A1:A5)");
    expect(escapeCsvCell("\t-2+3")).toBe("'\t-2+3");
    expect(escapeCsvCell("@HYPERLINK(\"http://evil\")")).toBe("\"'@HYPERLINK(\"\"http://evil\"\")\"");

    const doc = buildUtf8BomCsv(["الطالب", "الملاحظة"], [["أحمد, علي", "=1+1"]]);
    expect(doc.startsWith("\uFEFF")).toBe(true);
    expect(doc).toContain('"أحمد, علي"');
    expect(doc).toContain("'=1+1");
  });

  it("allowlists madrasaty-eg.vercel.app in resolveServerRequestOrigin and rejects legacy modarrag.vercel.app host header poisoning", () => {
    const validReq = new Request("https://madrasaty-eg.vercel.app/auth/callback", {
      headers: {
        "x-forwarded-host": "madrasaty-eg.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveServerRequestOrigin(validReq)).toBe("https://madrasaty-eg.vercel.app");

    const legacyReq = new Request("https://modarrag.vercel.app/auth/callback", {
      headers: {
        "x-forwarded-host": "modarrag.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveServerRequestOrigin(legacyReq)).toBe("https://madrasaty-eg.vercel.app");
  });
});

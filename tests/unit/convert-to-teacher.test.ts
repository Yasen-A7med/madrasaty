import { describe, expect, it } from "vitest";
import { resolveOAuthRoleIntent } from "@/application/auth/google-oauth-post-signin";
import {
  canConvertAccountToTeacher,
  convertToTeacherSchema,
} from "@/domain/account/role-conversion";

describe("Student-to-Teacher Self-Conversion Domain Rules", () => {
  it("allows conversion strictly for student accounts and blocks all other roles", () => {
    expect(canConvertAccountToTeacher("student")).toBe(true);
    expect(canConvertAccountToTeacher("teacher")).toBe(false);
    expect(canConvertAccountToTeacher("school_admin")).toBe(false);
    expect(canConvertAccountToTeacher("super_admin")).toBe(false);
  });

  it("accepts empty input for 1-click conversion and trims optional teacher metadata", () => {
    const minimal = convertToTeacherSchema.safeParse({});
    expect(minimal.success).toBe(true);

    const populated = convertToTeacherSchema.safeParse({
      specialtyAr: "  الرياضيات  ",
      qualificationsAr: "  بكالوريوس علوم وتربية  ",
      experienceYears: "7",
    });
    expect(populated.success).toBe(true);
    if (populated.success) {
      expect(populated.data.specialtyAr).toBe("الرياضيات");
      expect(populated.data.qualificationsAr).toBe("بكالوريوس علوم وتربية");
      expect(populated.data.experienceYears).toBe(7);
    }
  });

  it("rejects out-of-range experience years and oversized specialty strings", () => {
    expect(
      convertToTeacherSchema.safeParse({ experienceYears: -1 }).success
    ).toBe(false);
    expect(
      convertToTeacherSchema.safeParse({ experienceYears: 51 }).success
    ).toBe(false);
    expect(
      convertToTeacherSchema.safeParse({ specialtyAr: "أ".repeat(121) }).success
    ).toBe(false);
  });

  it("resolves Google OAuth teacher role intent cleanly from explicit role or /teacher next path", () => {
    expect(resolveOAuthRoleIntent("teacher", null)).toBe("teacher");
    expect(resolveOAuthRoleIntent(null, "/teacher")).toBe("teacher");
    expect(resolveOAuthRoleIntent(null, "/teacher/register")).toBe("teacher");
    expect(resolveOAuthRoleIntent(null, "/s/ali-bin-abi-talib/student")).toBe("student");
    expect(resolveOAuthRoleIntent("super_admin", "/super-admin")).toBe("student");
    expect(resolveOAuthRoleIntent(undefined, undefined)).toBe("student");
  });
});

import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canAdministerSchool,
  EXCLUSIVE_SUPER_ADMIN_EMAIL,
  isVerifiedSuperAdmin,
} from "@/application/auth/guards";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import { generateNumericOtpCode } from "@/infrastructure/security/otp-challenge";

describe("exclusive super_admin authorization guards", () => {
  it("grants super_admin privileges strictly to the active owner account", () => {
    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        is_active: true,
        email: EXCLUSIVE_SUPER_ADMIN_EMAIL,
      })
    ).toBe(true);

    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        is_active: true,
        email: "YASEEN-OTHER@gmail.com",
      })
    ).toBe(false);

    expect(
      isVerifiedSuperAdmin({
        role: "super_admin",
        is_active: false,
        email: EXCLUSIVE_SUPER_ADMIN_EMAIL,
      })
    ).toBe(false);

    expect(
      isVerifiedSuperAdmin({
        role: "school_admin",
        is_active: true,
        email: EXCLUSIVE_SUPER_ADMIN_EMAIL,
      })
    ).toBe(false);
  });

  it("allows exclusive super_admin across all schools while scoping school_admin strictly", () => {
    const owner = {
      role: "super_admin",
      is_active: true,
      email: EXCLUSIVE_SUPER_ADMIN_EMAIL,
      school_id: null,
    };
    const schoolAdmin = {
      role: "school_admin",
      is_active: true,
      email: "admin@school.eg",
      school_id: "school-a",
    };

    expect(canAdministerSchool(owner, "school-a")).toBe(true);
    expect(canAdministerSchool(owner, "school-b")).toBe(true);
    expect(canAdministerSchool(schoolAdmin, "school-a")).toBe(true);
    expect(canAdministerSchool(schoolAdmin, "school-b")).toBe(false);
  });
});

describe("custom OTP generator & HIBP k-anonymity check", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("generates 6-digit numeric OTP codes cleanly", () => {
    for (let i = 0; i < 10; i++) {
      expect(generateNumericOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it("detects leaked passwords matching HIBP SHA-1 suffix without sending plaintext", async () => {
    const sample = "ModarragTestBreach123";
    const sha1 = crypto.createHash("sha1").update(sample).digest("hex").toUpperCase();
    const suffix = sha1.slice(5);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(`${suffix}:42\r\nOTHERHASH0000:0\r\n`, { status: 200 })
    );

    const leaked = await checkLeakedPassword(sample);
    expect(leaked.compromised).toBe(true);
    expect(leaked.breachCount).toBe(42);
  });

  it("passes unique passwords cleanly when HIBP returns no suffix match", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:99\r\n", { status: 200 })
    );

    const safe = await checkLeakedPassword("Unique!Modarrag#991827");
    expect(safe.compromised).toBe(false);
    expect(safe.breachCount).toBe(0);
  });
});

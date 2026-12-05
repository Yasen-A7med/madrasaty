import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canAdministerSchool,
  EXCLUSIVE_SUPER_ADMIN_EMAIL,
  isVerifiedSuperAdmin,
} from "@/application/auth/guards";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import { generateNumericOtpCode } from "@/infrastructure/security/otp-challenge";

import { resolveServerRequestOrigin } from "@/lib/auth-origin";
import { resolveSigningSecret } from "@/lib/env";
import { resolveExternalVideoEmbed } from "@/lib/lecture-media";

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
    const sample = "MadrasatyTestBreach123";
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

    const safe = await checkLeakedPassword("Unique!Madrasaty#991827");
    expect(safe.compromised).toBe(false);
    expect(safe.breachCount).toBe(0);
  });
});

describe("adversarial security defenses (SSRF, Host Spoofing, Fail-Closed Signing)", () => {
  it("blocks private/loopback/metadata IPs and credentialed URLs in lecture media", () => {
    expect(resolveExternalVideoEmbed("https://127.0.0.1/secret.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://169.254.169.254/latest/meta-data/video.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("https://192.168.1.50/internal.m3u8")).toBeNull();
    expect(resolveExternalVideoEmbed("https://user:pass@cdn.example.com/lecture.mp4")).toBeNull();
    expect(resolveExternalVideoEmbed("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(resolveExternalVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src).toContain(
      "youtube-nocookie.com/embed/"
    );
  });

  it("neutralizes X-Forwarded-Host header poisoning against OAuth redirect origins", () => {
    const req = new Request("https://madrasaty-eg.vercel.app/api/auth/google-login", {
      headers: { "x-forwarded-host": "evil-phishing.attacker.com" },
    });
    expect(resolveServerRequestOrigin(req)).toBe("https://madrasaty-eg.vercel.app");
  });

  it("fails closed in deployed production when signing secrets are absent", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevVercel = process.env.VERCEL;
    const prevOtp = process.env.OTP_SIGNING_SECRET;
    const prevQr = process.env.QR_SIGNING_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.VERCEL = "1";
      delete process.env.OTP_SIGNING_SECRET;
      delete process.env.QR_SIGNING_SECRET;
      expect(() => resolveSigningSecret("otp")).toThrow();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      process.env.VERCEL = prevVercel;
      if (prevOtp !== undefined) process.env.OTP_SIGNING_SECRET = prevOtp;
      if (prevQr !== undefined) process.env.QR_SIGNING_SECRET = prevQr;
    }
  });
});

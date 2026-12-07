import crypto from "node:crypto";
import { cookies } from "next/headers";
import { resolveSigningSecret } from "@/lib/env";
import { createSupabaseAdminClient } from "@/infrastructure/supabase/server";

const OTP_COOKIE_NAME = "madrasaty_otp_challenge";
const OTP_TTL_SECONDS = 10 * 60;
const MAX_OTP_ATTEMPTS = 5;

export interface PendingStudentOtpPayload {
  readonly accountType: "student";
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly password: string;
  readonly schoolId: string;
  readonly customSchoolNameAr?: string | null;
  readonly gradeId?: string | null;
  readonly gradeCode?: string | null;
  readonly trackId: string;
  readonly trackCode?: string | null;
  readonly selectedElectiveSubjectId: string | null;
  readonly selectedElectiveNameAr?: string | null;
}

export interface PendingTeacherOtpPayload {
  readonly accountType: "teacher";
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly password: string;
  readonly specialtyAr: string;
  readonly qualificationsAr: string;
  readonly experienceYears: number;
  readonly teachingSubjects?: readonly string[];
  readonly teachingGrades?: readonly string[];
  readonly whatsappPhone?: string | null;
  readonly bioAr?: string | null;
  readonly targetSchoolId: string | null;
  readonly customSchoolNameAr?: string | null;
  readonly applicationNoteAr: string | null;
}

export type PendingOtpPayload =
  | PendingStudentOtpPayload
  | PendingTeacherOtpPayload;

interface SealedOtpEnvelope {
  readonly challengeId: string;
  readonly email: string;
  readonly codeHash: string;
  readonly expiresAtMs: number;
  readonly payload: PendingOtpPayload;
}

const attemptTracker = new Map<string, number>();
const consumedChallenges = new Map<string, number>();

function getOtpKeyMaterial(): Buffer {
  const secret = resolveSigningSecret("otp");
  return crypto.createHash("sha256").update(`madrasaty-otp-v1:${secret}`).digest();
}

function hashOtpCode(challengeId: string, email: string, otpCode: string): string {
  const key = getOtpKeyMaterial();
  return crypto
    .createHmac("sha256", key)
    .update(`${challengeId}:${email.trim().toLowerCase()}:${otpCode.trim()}`)
    .digest("hex");
}

function encryptEnvelope(envelope: SealedOtpEnvelope): string {
  const key = getOtpKeyMaterial();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(envelope), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function decryptEnvelope(token: string): SealedOtpEnvelope | null {
  try {
    const [ivB64, tagB64, dataB64] = token.split(".");
    if (!ivB64 || !tagB64 || !dataB64) {
      return null;
    }
    const key = getOtpKeyMaterial();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");
    const parsed = JSON.parse(decrypted) as SealedOtpEnvelope;
    if (!parsed?.challengeId || !parsed?.email || !parsed?.codeHash || !parsed?.payload) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateNumericOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

async function setOtpChallengeCookie(sealed: string, maxAgeSeconds: number): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(OTP_COOKIE_NAME, sealed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

/**
 * Issues and persists an AES-256-GCM encrypted OTP challenge (cookie + DB audit if admin key exists).
 */
export async function issueOtpChallenge(
  payload: PendingOtpPayload
): Promise<{ readonly otpCode: string; readonly challengeId: string }> {
  const challengeId = crypto.randomUUID();
  const normalizedEmail = payload.email.trim().toLowerCase();
  const otpCode = generateNumericOtpCode();
  const codeHash = hashOtpCode(challengeId, normalizedEmail, otpCode);
  const expiresAtMs = Date.now() + OTP_TTL_SECONDS * 1000;

  const envelope: SealedOtpEnvelope = {
    challengeId,
    email: normalizedEmail,
    codeHash,
    expiresAtMs,
    payload: {
      ...payload,
      email: normalizedEmail,
    },
  };

  const sealed = encryptEnvelope(envelope);
  await setOtpChallengeCookie(sealed, OTP_TTL_SECONDS);

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    await supabaseAdmin
      .from("email_otp_verifications")
      .insert({
        id: challengeId,
        email: normalizedEmail,
        purpose:
          payload.accountType === "teacher" ? "teacher_register" : "student_register",
        code_hash: codeHash,
        encrypted_payload: sealed,
        attempts: 0,
        max_attempts: MAX_OTP_ATTEMPTS,
        expires_at: new Date(expiresAtMs).toISOString(),
      })
      .then(() => undefined, () => undefined);
  }

  return { otpCode, challengeId };
}

/**
 * Re-issues a fresh 6-digit OTP preserving the pending signup payload in the sealed cookie.
 */
export async function rotateOtpChallenge(
  expectedEmail: string
): Promise<
  | { readonly ok: true; readonly otpCode: string; readonly payload: PendingOtpPayload }
  | { readonly ok: false; readonly message: string }
> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(OTP_COOKIE_NAME)?.value;
  if (!raw) {
    return {
      ok: false,
      message: "انتهت جلسة التسجيل المؤقتة. يرجى إعادة إرسال البيانات من جديد.",
    };
  }

  const existing = decryptEnvelope(raw);
  if (!existing || existing.email !== expectedEmail.trim().toLowerCase()) {
    return {
      ok: false,
      message: "تعذر مطابقة طلب التحقق مع البريد المدخل.",
    };
  }

  const { otpCode } = await issueOtpChallenge(existing.payload);
  return { ok: true, otpCode, payload: existing.payload };
}

/**
 * Verifies the user's 6-digit OTP against the AES-256-GCM sealed challenge, enforcing
 * expiry, single-use replay prevention, and constant-time HMAC comparison.
 */
export async function verifyAndConsumeOtpChallenge(
  email: string,
  submittedCode: string
): Promise<
  | { readonly ok: true; readonly payload: PendingOtpPayload }
  | { readonly ok: false; readonly message: string }
> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanCode = submittedCode.trim();

  const cookieStore = await cookies();
  const raw = cookieStore.get(OTP_COOKIE_NAME)?.value;
  if (!raw) {
    return {
      ok: false,
      message: "انتهت صلاحية جلسة التحقق. أعد إرسال البيانات للحصول على رمز جديد.",
    };
  }

  const envelope = decryptEnvelope(raw);
  if (!envelope || envelope.email !== normalizedEmail) {
    return {
      ok: false,
      message: "جلسة التحقق غير مطابقة للبريد الإلكتروني المدخل.",
    };
  }

  if (Date.now() > envelope.expiresAtMs) {
    await setOtpChallengeCookie("", 0);
    return {
      ok: false,
      message: "انتهت صلاحية رمز التحقق (١٠ دقائق). يرجى طلب رمز جديد.",
    };
  }

  const consumedUntil = consumedChallenges.get(envelope.challengeId);
  if (consumedUntil && consumedUntil > Date.now()) {
    return {
      ok: false,
      message: "تم استخدام رمز التحقق هذا مسبقاً.",
    };
  }

  const supabaseAdmin = createSupabaseAdminClient();
  let dbAttempts = attemptTracker.get(envelope.challengeId) ?? 0;

  if (supabaseAdmin) {
    const { data: dbRow } = await supabaseAdmin
      .from("email_otp_verifications")
      .select("attempts, max_attempts, used_at, expires_at")
      .eq("id", envelope.challengeId)
      .maybeSingle();

    if (dbRow?.used_at) {
      return {
        ok: false,
        message: "تم استخدام رمز التحقق هذا مسبقاً.",
      };
    }

    if (dbRow && dbRow.attempts >= dbRow.max_attempts) {
      await setOtpChallengeCookie("", 0);
      return {
        ok: false,
        message: "تم تجاوز الحد الأقصى لمحاولات إدخال الرمز. يرجى طلب رمز جديد.",
      };
    }

    if (dbRow) {
      dbAttempts = Math.max(dbAttempts, dbRow.attempts);
    }
  }

  if (dbAttempts >= MAX_OTP_ATTEMPTS) {
    await setOtpChallengeCookie("", 0);
    return {
      ok: false,
      message: "تم تجاوز الحد الأقصى لمحاولات إدخال الرمز. يرجى طلب رمز جديد.",
    };
  }

  const submittedHash = hashOtpCode(envelope.challengeId, normalizedEmail, cleanCode);
  const expectedBuf = Buffer.from(envelope.codeHash, "hex");
  const submittedBuf = Buffer.from(submittedHash, "hex");

  const isMatch =
    expectedBuf.length === submittedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, submittedBuf);

  if (!isMatch) {
    const nextAttempts = dbAttempts + 1;
    attemptTracker.set(envelope.challengeId, nextAttempts);
    if (supabaseAdmin) {
      await supabaseAdmin
        .from("email_otp_verifications")
        .update({ attempts: nextAttempts })
        .eq("id", envelope.challengeId)
        .then(() => undefined, () => undefined);
    }
    return {
      ok: false,
      message: "رمز التحقق غير صحيح. راجع الأرقام الستة وأعد المحاولة.",
    };
  }

  consumedChallenges.set(envelope.challengeId, Date.now() + OTP_TTL_SECONDS * 1000);
  if (supabaseAdmin) {
    await supabaseAdmin
      .from("email_otp_verifications")
      .update({ used_at: new Date().toISOString() })
      .eq("id", envelope.challengeId)
      .then(() => undefined, () => undefined);
  }
  await setOtpChallengeCookie("", 0);

  return { ok: true, payload: envelope.payload };
}

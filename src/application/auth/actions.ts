"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import { isVerifiedSuperAdmin } from "@/application/auth/guards";
import { err, ok, type ActionResult } from "@/domain/common/result";
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { sendOtpVerificationEmail } from "@/infrastructure/email/gmail-smtp";
import { checkLeakedPassword } from "@/infrastructure/security/hibp";
import {
  issueOtpChallenge,
  rotateOtpChallenge,
  verifyAndConsumeOtpChallenge,
} from "@/infrastructure/security/otp-challenge";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { getClientIpHint } from "@/infrastructure/security/request-ip";
import { verifyTurnstileToken } from "@/infrastructure/security/turnstile";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";
import { getActiveSchools } from "@/infrastructure/supabase/catalog";

const signInSchema = z.object({
  email: z.string().trim().email("يرجى إدخال بريد إلكتروني صحيح."),
  password: z.string().min(6, "كلمة المرور يجب أن لا تقل عن ٦ أحرف."),
});

const signUpStudentOtpSchema = z.object({
  fullName: z.string().trim().min(3, "يرجى كتابة الاسم الثلاثي كاملاً.").max(120),
  email: z.string().trim().email("يرجى إدخال بريد إلكتروني صحيح."),
  phone: z
    .string()
    .trim()
    .regex(/^01[0125][0-9]{8}$/, "رقم الهاتف المصري يجب أن يكون ١١ رقماً ويبدأ بـ 01."),
  password: z.string().min(8, "كلمة المرور يجب أن لا تقل عن ٨ أحرف.").max(128),
  schoolId: z.string().min(1, "يرجى اختيار المدرسة."),
  customSchoolNameAr: z.string().trim().max(120).optional().nullable(),
  gradeId: z.string().uuid("يرجى اختيار الصف الدراسي.").optional(),
  trackId: z.string().uuid("يرجى اختيار الشعبة أو المسار الدراسي."),
  selectedElectiveSubjectId: z.string().uuid().nullable().optional(),
  turnstileToken: z.string().optional(),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صالح."),
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "أدخل رمز التحقق المكون من ٦ أرقام المرسل إلى بريدك."),
});

const resendOtpSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صالح."),
});

function resolveRedirectPath(
  role: UserRole,
  schoolSlug: string | null,
  hasEnrollment: boolean,
  isSuper: boolean
): string {
  if (isSuper) {
    return "/super-admin";
  }
  switch (role) {
    case "super_admin":
      return "/";
    case "school_admin":
      return schoolSlug ? `/s/${schoolSlug}/admin` : "/";
    case "teacher":
      return "/teacher";
    case "student":
      return hasEnrollment && schoolSlug
        ? `/s/${schoolSlug}/student`
        : "/settings?setup=1";
  }
}

function mapAuthErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "بيانات الدخول غير صحيحة. يرجى التحقق من البريد الإلكتروني وكلمة المرور.";
  }
  if (lower.includes("email not confirmed")) {
    return "حسابك في انتظار تفعيل البريد الإلكتروني بالرمز المرسل إليك.";
  }
  if (lower.includes("token has expired") || lower.includes("invalid")) {
    return "رمز التحقق غير صحيح أو انتهت صلاحيته. يمكنك طلب إرسال رمز جديد.";
  }
  return rawMessage;
}

export async function signInWithPasswordAction(input: {
  email: string;
  password: string;
}): Promise<
  ActionResult<{ redirectTo: string; requiresOtp?: boolean; email?: string }>
> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى التحقق من البريد الإلكتروني وكلمة المرور."
    );
  }

  const clientIp = await getClientIpHint();
  const limit = await checkRateLimit(`auth:login:${clientIp}:${parsed.data.email.toLowerCase()}`, {
    limit: 12,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    return err("RATE_LIMITED", "محاولات دخول متكررة، يرجى الانتظار قليلاً.");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    const msg = mapAuthErrorMessage(error?.message ?? "");
    return err("UNAUTHORIZED", msg);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return err("FORBIDDEN", "هذا الحساب غير مفعل حالياً.");
  }

  const isSuper = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: profile.email ?? data.user.email,
  });

  let schoolSlug: string | null = null;
  if (profile.school_id) {
    const activeSchools = await getActiveSchools().catch(() => []);
    const cachedSchool = activeSchools.find((s) => s.id === profile.school_id);
    if (cachedSchool) {
      schoolSlug = cachedSchool.slug;
    } else {
      const { data: school } = await supabase
        .from("schools")
        .select("slug")
        .eq("id", profile.school_id)
        .maybeSingle();
      schoolSlug = school?.slug ?? null;
    }
  }

  let hasEnrollment = false;
  if (profile.role === "student" && profile.school_id) {
    const { data: enr } = await supabase
      .from("student_enrollments")
      .select("id")
      .eq("student_id", data.user.id)
      .eq("school_id", profile.school_id)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    hasEnrollment = Boolean(enr);
  }

  return ok({
    redirectTo: resolveRedirectPath(profile.role, schoolSlug, hasEnrollment, isSuper),
  });
}

/**
 * Validates student K-12 registration data, checks password against HIBP k-Anonymity,
 * issues a server-signed 6-digit OTP challenge, and dispatches via Madrasaty Gmail SMTP (zero Supabase limit).
 */
export async function signUpStudentWithOtpAction(
  rawInput: z.infer<typeof signUpStudentOtpSchema>
): Promise<ActionResult<{ readonly requiresOtp: true; readonly email: string }>> {
  const parsed = signUpStudentOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى استكمال كافة البيانات المطلوبة بشكل صحيح."
    );
  }

  const clientIp = await getClientIpHint();
  const turnstileRes = await verifyTurnstileToken(parsed.data.turnstileToken, {
    remoteIp: clientIp,
  });
  if (!turnstileRes.ok) {
    return err("FORBIDDEN", "تعذر التحقق الأمني من الطلب.");
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const limit = await checkRateLimit(`auth:signup:${clientIp}:${normalizedEmail}`, {
    limit: 6,
    windowMs: 120_000,
  });
  if (!limit.allowed) {
    return err("RATE_LIMITED", "محاولات تسجيل متكررة، يرجى الانتظار قليلاً.");
  }

  const leakedCheck = await checkLeakedPassword(parsed.data.password);
  if (leakedCheck.compromised) {
    return err(
      "VALIDATION_ERROR",
      "كلمة المرور هذه ظهرت في تسريبات بيانات سابقة. يرجى اختيار كلمة مرور أقوى وأكثر تفرداً."
    );
  }

  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (existingProfile) {
      return err(
        "CONFLICT",
        "هذا البريد الإلكتروني مسجل بالفعل. يرجى تسجيل الدخول مباشرة."
      );
    }
  }

  const supabase = await createSupabaseServerClient();

  const isCustomSchool = parsed.data.schoolId === "__other__";
  const cleanCustomSchool = parsed.data.customSchoolNameAr?.trim() ?? "";

  if (isCustomSchool && cleanCustomSchool.length < 3) {
    return err("VALIDATION_ERROR", "يرجى كتابة اسم مدرستك (٣ أحرف على الأقل).");
  }

  let templateSchoolId = parsed.data.schoolId;
  if (isCustomSchool) {
    const { data: fallbackSchool } = await supabase
      .from("schools")
      .select("id")
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!fallbackSchool) {
      return err("INTERNAL_ERROR", "تعذر تحميل مسارات البكالوريا.");
    }
    templateSchoolId = fallbackSchool.id;
  } else {
    const { data: schoolCheck } = await supabase
      .from("schools")
      .select("id")
      .eq("id", parsed.data.schoolId)
      .eq("is_active", true)
      .maybeSingle();
    if (!schoolCheck) {
      return err("VALIDATION_ERROR", "المدرسة المختارة غير متاحة.");
    }
  }

  const { data: trackRow } = await supabase
    .from("academic_tracks")
    .select("id, code, grade_id")
    .eq("id", parsed.data.trackId)
    .eq("school_id", templateSchoolId)
    .eq("is_active", true)
    .maybeSingle();

  if (!trackRow) {
    return err("VALIDATION_ERROR", "الشعبة أو المسار الدراسي المختار غير متاح لهذه المدرسة.");
  }

  const targetGradeId = parsed.data.gradeId ?? trackRow.grade_id;
  if (trackRow.grade_id !== targetGradeId) {
    return err("VALIDATION_ERROR", "المسار المختار غير تابع للصف الدراسي المحدد.");
  }

  const { data: gradeRow } = await supabase
    .from("academic_grades")
    .select("id, code")
    .eq("id", targetGradeId)
    .eq("school_id", templateSchoolId)
    .eq("is_active", true)
    .maybeSingle();

  if (!gradeRow) {
    return err("VALIDATION_ERROR", "الصف الدراسي المختار غير متاح في هذه المدرسة.");
  }

  const { data: trackSubjects } = await supabase
    .from("track_subjects")
    .select("subject_id, subjects!track_subjects_subject_id_fkey ( id, name_ar, subject_type, is_active )")
    .eq("track_id", trackRow.id);

  const activeElectives = (trackSubjects ?? [])
    .map((ts) => ts.subjects as unknown as { id: string; name_ar: string; subject_type: string; is_active: boolean } | null)
    .filter((s): s is { id: string; name_ar: string; subject_type: string; is_active: boolean } =>
      Boolean(s && s.is_active && s.subject_type === "track_elective")
    );
  const electiveMap = new Map(activeElectives.map((s) => [s.id, s.name_ar]));

  if (electiveMap.size > 0) {
    if (
      !parsed.data.selectedElectiveSubjectId ||
      !electiveMap.has(parsed.data.selectedElectiveSubjectId)
    ) {
      return err(
        "VALIDATION_ERROR",
        "يرجى اختيار المادة التخصصية الواحدة المطلوبة لهذا المسار."
      );
    }
  }

  const { otpCode } = await issueOtpChallenge({
    accountType: "student",
    fullName: parsed.data.fullName,
    email: normalizedEmail,
    phone: parsed.data.phone,
    password: parsed.data.password,
    schoolId: isCustomSchool ? "__other__" : templateSchoolId,
    customSchoolNameAr: isCustomSchool ? cleanCustomSchool : null,
    gradeId: gradeRow.id,
    gradeCode: gradeRow.code,
    trackId: trackRow.id,
    trackCode: trackRow.code,
    selectedElectiveSubjectId:
      electiveMap.size > 0 ? parsed.data.selectedElectiveSubjectId ?? null : null,
    selectedElectiveNameAr:
      parsed.data.selectedElectiveSubjectId
        ? electiveMap.get(parsed.data.selectedElectiveSubjectId) ?? null
        : null,
  });

  const emailRes = await sendOtpVerificationEmail({
    toEmail: normalizedEmail,
    recipientName: parsed.data.fullName,
    otpCode,
    accountType: "student",
  });

  if (!emailRes.sent) {
    return err(
      "INTERNAL_ERROR",
      emailRes.error ?? "تعذر إرسال رمز التحقق إلى البريد الإلكتروني."
    );
  }

  return ok({ requiresOtp: true, email: normalizedEmail });
}

/**
 * Verifies the 6-digit Gmail OTP challenge, persists the confirmed user account cleanly,
 * signs in immediately, completes Baccalaureate onboarding or teacher profile persistence,
 * and routes to the target portal.
 */
export async function verifySignupOtpAction(
  rawInput: z.infer<typeof verifyOtpSchema>
): Promise<ActionResult<{ readonly redirectTo: string }>> {
  const parsed = verifyOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "يرجى إدخال رمز التحقق الصحيح."
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const clientIp = await getClientIpHint();
  const rl = await checkRateLimit(`auth:verify_otp:${clientIp}:${normalizedEmail}`, {
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return err("RATE_LIMITED", "محاولات تحقق كثيرة، يرجى الانتظار قليلاً.");
  }

  const verified = await verifyAndConsumeOtpChallenge(
    normalizedEmail,
    parsed.data.token
  );
  if (!verified.ok) {
    return err("VALIDATION_ERROR", verified.message);
  }

  const payload = verified.payload;
  const userMetadata =
    payload.accountType === "teacher"
      ? {
          role_intent: "teacher",
          full_name: payload.fullName,
          phone: payload.phone,
          specialty_ar: payload.specialtyAr,
          qualifications_ar: payload.qualificationsAr,
          experience_years: payload.experienceYears,
          school_id: payload.targetSchoolId,
          application_note_ar: payload.applicationNoteAr,
        }
      : {
          role_intent: "student",
          full_name: payload.fullName,
          phone: payload.phone,
          school_id: payload.schoolId,
          grade_id: payload.gradeId ?? null,
          track_id: payload.trackId,
          selected_elective_subject_id: payload.selectedElectiveSubjectId,
        };

  const supabase = await createSupabaseServerClient();
  const supabaseAdmin = createSupabaseAdminClient();

  let userId: string | null = null;

  if (supabaseAdmin) {
    const { data: created, error: createErr } =
      await supabaseAdmin.auth.admin.createUser({
        email: payload.email,
        password: payload.password,
        email_confirm: true,
        user_metadata: userMetadata,
      });

    if (createErr || !created.user) {
      const lower = (createErr?.message ?? "").toLowerCase();
      if (lower.includes("already")) {
        return err(
          "CONFLICT",
          "هذا البريد الإلكتروني مسجل بالفعل. يرجى تسجيل الدخول."
        );
      }
      return err(
        "INTERNAL_ERROR",
        createErr?.message ?? "تعذر إنشاء الحساب في قاعدة البيانات."
      );
    }

    userId = created.user.id;
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: payload.email,
      password: payload.password,
    });
    if (signInErr) {
      return err("UNAUTHORIZED", mapAuthErrorMessage(signInErr.message));
    }
  } else {
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: { data: userMetadata },
    });

    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes("already registered")) {
        return err(
          "CONFLICT",
          "هذا البريد الإلكتروني مسجل بالفعل. يرجى تسجيل الدخول."
        );
      }
      return err("VALIDATION_ERROR", error.message || "تعذر إنشاء الحساب.");
    }

    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return err("CONFLICT", "هذا البريد الإلكتروني مسجل بالفعل.");
    }

    if (!data.session) {
      return err(
        "INTERNAL_ERROR",
        "تم التحقق من بريدك برمز Gmail بنجاح، لكن مشروع Supabase ما زال يطلب تأكيداً إضافياً لأن مفتاح SUPABASE_SERVICE_ROLE_KEY غير مضاف بعد."
      );
    }

    userId = data.user?.id ?? null;
  }

  if (payload.accountType === "teacher") {
    if (userId) {
      const targetClient = supabaseAdmin ?? supabase;
      await targetClient
        .from("teacher_profiles")
        .update({
          teaching_subjects: [...(payload.teachingSubjects ?? [])],
          teaching_grades: [...(payload.teachingGrades ?? [])],
          whatsapp_phone: payload.whatsappPhone ?? null,
          bio_ar: payload.bioAr ?? null,
        })
        .eq("id", userId);
    }

    if (payload.targetSchoolId === "__other__" && payload.customSchoolNameAr) {
      const { data: customSchoolRes } = await supabase.rpc("register_custom_school", {
        p_school_name_ar: payload.customSchoolNameAr,
      });
      if (customSchoolRes?.ok && customSchoolRes.school_id) {
        await supabase.rpc("apply_teacher_to_school", {
          p_school_id: customSchoolRes.school_id,
          p_note_ar: payload.applicationNoteAr ?? null,
        });
        revalidateTag("catalog", "max");
      }
    }
    return ok({ redirectTo: "/teacher" });
  }

  let finalSchoolId = payload.schoolId;
  let finalGradeId = payload.gradeId ?? null;
  let finalTrackId = payload.trackId;
  let finalElectiveId = payload.selectedElectiveSubjectId;

  if (payload.schoolId === "__other__" && payload.customSchoolNameAr) {
    const { data: customSchoolRes } = await supabase.rpc("register_custom_school", {
      p_school_name_ar: payload.customSchoolNameAr,
    });
    if (customSchoolRes?.ok && customSchoolRes.school_id) {
      finalSchoolId = customSchoolRes.school_id;
      revalidateTag("catalog", "max");

      if (payload.gradeCode) {
        const { data: newGrade } = await supabase
          .from("academic_grades")
          .select("id")
          .eq("school_id", finalSchoolId)
          .eq("code", payload.gradeCode)
          .eq("is_active", true)
          .maybeSingle();
        if (newGrade) {
          finalGradeId = newGrade.id;
        }
      }

      if (payload.trackCode && finalGradeId) {
        const { data: newTrack } = await supabase
          .from("academic_tracks")
          .select("id")
          .eq("school_id", finalSchoolId)
          .eq("grade_id", finalGradeId)
          .eq("code", payload.trackCode)
          .maybeSingle();
        if (newTrack) {
          finalTrackId = newTrack.id;
        }
      }

      if (payload.selectedElectiveNameAr && finalGradeId) {
        const { data: newSubj } = await supabase
          .from("subjects")
          .select("id")
          .eq("school_id", finalSchoolId)
          .eq("grade_id", finalGradeId)
          .eq("name_ar", payload.selectedElectiveNameAr)
          .eq("is_active", true)
          .maybeSingle();
        if (newSubj) {
          finalElectiveId = newSubj.id;
        }
      }
    }
  }

  if (userId) {
    const { data: existingEnr } = await supabase
      .from("student_enrollments")
      .select("id")
      .eq("student_id", userId)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!existingEnr) {
      let resolvedGradeId = finalGradeId;
      if (!resolvedGradeId && finalTrackId) {
        const { data: trackInfo } = await supabase
          .from("academic_tracks")
          .select("grade_id")
          .eq("id", finalTrackId)
          .maybeSingle();
        resolvedGradeId = trackInfo?.grade_id ?? null;
      }

      if (resolvedGradeId) {
        await supabase.rpc("complete_student_onboarding", {
          p_school_id: finalSchoolId,
          p_full_name: payload.fullName,
          p_phone: payload.phone,
          p_grade_id: resolvedGradeId,
          p_track_id: finalTrackId,
          p_selected_elective_subject_id: finalElectiveId,
        });
      }
    }
  }

  const { data: school } = await supabase
    .from("schools")
    .select("slug")
    .eq("id", finalSchoolId)
    .maybeSingle();

  if (school?.slug) {
    return ok({ redirectTo: `/s/${school.slug}/student` });
  }

  return ok({ redirectTo: "/settings?setup=1" });
}

/**
 * Rotates and resends a fresh 6-digit OTP email directly via Gmail SMTP.
 */
export async function resendSignupOtpAction(
  rawInput: z.infer<typeof resendOtpSchema>
): Promise<ActionResult<{ readonly sent: true }>> {
  const parsed = resendOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "البريد الإلكتروني غير صالح.");
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const clientIp = await getClientIpHint();
  const limit = await checkRateLimit(`auth:resend:${clientIp}:${normalizedEmail}`, {
    limit: 3,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    return err("RATE_LIMITED", "يرجى الانتظار دقيقة قبل إعادة طلب الرمز.");
  }

  const rotated = await rotateOtpChallenge(normalizedEmail);
  if (!rotated.ok) {
    return err("VALIDATION_ERROR", rotated.message);
  }

  const sentRes = await sendOtpVerificationEmail({
    toEmail: rotated.payload.email,
    recipientName: rotated.payload.fullName,
    otpCode: rotated.otpCode,
    accountType: rotated.payload.accountType,
  });

  if (!sentRes.sent) {
    return err("INTERNAL_ERROR", sentRes.error ?? "تعذر إعادة إرسال رمز التحقق.");
  }

  return ok({ sent: true });
}

export async function signOutAction(): Promise<ActionResult<{ ok: true }>> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    return err("INTERNAL_ERROR", "تعذر تسجيل الخروج حالياً.");
  }
  revalidatePath("/", "layout");
  return ok({ ok: true });
}

export interface UserContext {
  readonly userId: string;
  readonly role: UserRole;
  readonly email: string | null;
  readonly isSuperAdmin: boolean;
  readonly schoolId: string | null;
  readonly schoolSlug: string | null;
  readonly fullName: string;
}

export const getCurrentUserContext = cache(async (): Promise<UserContext | null> => {
  const user = await getAuthenticatedUser();
  if (!user) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, full_name, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return null;
  }

  let schoolSlug: string | null = null;
  if (profile.school_id) {
    const activeSchools = await getActiveSchools().catch(() => []);
    const cachedSchool = activeSchools.find((s) => s.id === profile.school_id);
    if (cachedSchool) {
      schoolSlug = cachedSchool.slug;
    } else {
      const { data: school } = await supabase
        .from("schools")
        .select("slug")
        .eq("id", profile.school_id)
        .maybeSingle();
      schoolSlug = school?.slug ?? null;
    }
  }

  const resolvedEmail = profile.email ?? user.email ?? null;
  const superAdmin = isVerifiedSuperAdmin({
    role: profile.role,
    is_active: profile.is_active,
    email: resolvedEmail,
  });

  return {
    userId: user.id,
    role: profile.role,
    email: resolvedEmail,
    isSuperAdmin: superAdmin,
    schoolId: profile.school_id,
    schoolSlug,
    fullName: profile.full_name,
  };
});

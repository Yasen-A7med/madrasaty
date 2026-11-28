"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { err, ok, type ActionResult } from "@/domain/common/result";
import { GRADE_CODES } from "@/domain/academic/schemas";
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { verifyTurnstileToken } from "@/infrastructure/security/turnstile";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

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
  schoolId: z.string().uuid("يرجى اختيار المدرسة."),
  trackId: z.string().uuid("يرجى اختيار مسار البكالوريا."),
  selectedElectiveSubjectId: z.string().uuid().nullable().optional(),
  turnstileToken: z.string().optional(),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صالح."),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,8}$/, "أدخل رمز التحقق الرقمي المرسل إلى بريدك الإلكتروني."),
});

const resendOtpSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صالح."),
});

export type DemoRoleKey =
  | "school_admin"
  | "teacher_101"
  | "student_201"
  | "student_202";

const DEMO_CREDENTIALS: Record<DemoRoleKey, { email: string; password: string }> = {
  school_admin: {
    email: "admin-ad101@ali-bin-abi-talib.modarrag.app",
    password: "Modarrag@2026!",
  },
  teacher_101: {
    email: "teacher-t101@ali-bin-abi-talib.modarrag.app",
    password: "Modarrag@2026!",
  },
  student_201: {
    email: "student-s201@ali-bin-abi-talib.modarrag.app",
    password: "Modarrag@2026!",
  },
  student_202: {
    email: "student-s202@ali-bin-abi-talib.modarrag.app",
    password: "Modarrag@2026!",
  },
};

const demoRoleKeySchema = z.object({
  roleKey: z.enum([
    "school_admin",
    "teacher_101",
    "student_201",
    "student_202",
  ]),
});

function resolveRedirectPath(
  role: UserRole,
  schoolSlug: string | null,
  hasEnrollment: boolean
): string {
  switch (role) {
    case "school_admin":
      return schoolSlug ? `/s/${schoolSlug}/admin` : "/";
    case "teacher":
      return "/teacher";
    case "gate_scanner":
      return schoolSlug ? `/s/${schoolSlug}/teacher` : "/";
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

  const limit = await checkRateLimit(`auth:login:${parsed.data.email.toLowerCase()}`);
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
    .select("role, school_id, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return err("FORBIDDEN", "هذا الحساب غير مفعل حالياً.");
  }

  let schoolSlug: string | null = null;
  if (profile.school_id) {
    const { data: school } = await supabase
      .from("schools")
      .select("slug")
      .eq("id", profile.school_id)
      .maybeSingle();
    schoolSlug = school?.slug ?? null;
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
    redirectTo: resolveRedirectPath(profile.role, schoolSlug, hasEnrollment),
  });
}

export async function signInDemoRoleAction(input: {
  roleKey: DemoRoleKey;
}): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = demoRoleKeySchema.safeParse(input);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "الحساب التجريبي المختار غير صالح.");
  }

  const credentials = DEMO_CREDENTIALS[parsed.data.roleKey];
  const res = await signInWithPasswordAction(credentials);
  if (!res.ok) {
    return res;
  }
  return ok({ redirectTo: res.data.redirectTo });
}

/**
 * Creates a real Student account in Supabase Auth with full Baccalaureate profile metadata
 * and sends a real mandatory Email OTP verification code before activation.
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

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken);
  if (!turnstileOk) {
    return err("FORBIDDEN", "تعذر التحقق الأمني من الطلب.");
  }

  const limit = await checkRateLimit(`auth:signup:${parsed.data.email.toLowerCase()}`);
  if (!limit.allowed) {
    return err("RATE_LIMITED", "محاولات تسجيل متكررة، يرجى الانتظار قليلاً.");
  }

  const supabase = await createSupabaseServerClient();

  const { data: school } = await supabase
    .from("schools")
    .select("id")
    .eq("id", parsed.data.schoolId)
    .eq("is_active", true)
    .maybeSingle();

  if (!school) {
    return err("VALIDATION_ERROR", "المدرسة المختارة غير متاحة.");
  }

  const { data: gradeRow } = await supabase
    .from("academic_grades")
    .select("id")
    .eq("school_id", school.id)
    .eq("code", GRADE_CODES.SEC_2_BACC)
    .eq("is_active", true)
    .maybeSingle();

  if (!gradeRow) {
    return err("VALIDATION_ERROR", "الصف الثاني الثانوي بكالوريا غير مهيأ في هذه المدرسة.");
  }

  const { data: trackRow } = await supabase
    .from("academic_tracks")
    .select("id")
    .eq("id", parsed.data.trackId)
    .eq("school_id", school.id)
    .eq("grade_id", gradeRow.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!trackRow) {
    return err("VALIDATION_ERROR", "المسار الدراسي المختار غير متاح لهذه المدرسة.");
  }

  const { data: trackSubjects } = await supabase
    .from("track_subjects")
    .select("subject_id, subjects!track_subjects_subject_id_fkey ( id, subject_type, is_active )")
    .eq("track_id", trackRow.id);

  const electiveIds = new Set(
    (trackSubjects ?? [])
      .map((ts) => ts.subjects as unknown as { id: string; subject_type: string; is_active: boolean } | null)
      .filter((s): s is { id: string; subject_type: string; is_active: boolean } =>
        Boolean(s && s.is_active && s.subject_type === "track_elective")
      )
      .map((s) => s.id)
  );

  if (electiveIds.size > 0) {
    if (
      !parsed.data.selectedElectiveSubjectId ||
      !electiveIds.has(parsed.data.selectedElectiveSubjectId)
    ) {
      return err(
        "VALIDATION_ERROR",
        "يرجى اختيار اللغة الثانية المطلوبة لمسار الآداب والفنون."
      );
    }
  }

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        role_intent: "student",
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        school_id: school.id,
        track_id: trackRow.id,
        selected_elective_subject_id:
          electiveIds.size > 0 ? parsed.data.selectedElectiveSubjectId : null,
      },
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already registered")) {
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

  return ok({ requiresOtp: true, email: parsed.data.email });
}

/**
 * Verifies the Email OTP signup code, activates the authenticated session,
 * ensures student enrollment or teacher profile persistence, and resolves target portal.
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

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token.trim(),
    type: "signup",
  });

  if (error || !data.user) {
    return err("VALIDATION_ERROR", mapAuthErrorMessage(error?.message ?? "رمز التحقق غير صالح."));
  }

  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, full_name, phone")
    .eq("id", data.user.id)
    .maybeSingle();

  const role = profile?.role ?? (meta.role_intent === "teacher" ? "teacher" : "student");

  if (role === "teacher") {
    return ok({ redirectTo: "/teacher" });
  }

  const schoolId =
    profile?.school_id ?? (typeof meta.school_id === "string" ? meta.school_id : null);
  const trackId = typeof meta.track_id === "string" ? meta.track_id : null;
  const electiveId =
    typeof meta.selected_elective_subject_id === "string"
      ? meta.selected_elective_subject_id
      : null;

  if (schoolId && trackId) {
    const { data: existingEnr } = await supabase
      .from("student_enrollments")
      .select("id")
      .eq("student_id", data.user.id)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!existingEnr) {
      const { data: gradeRow } = await supabase
        .from("academic_grades")
        .select("id")
        .eq("school_id", schoolId)
        .eq("code", GRADE_CODES.SEC_2_BACC)
        .eq("is_active", true)
        .maybeSingle();

      if (gradeRow) {
        await supabase.rpc("complete_student_onboarding", {
          p_school_id: schoolId,
          p_full_name:
            profile?.full_name ??
            (typeof meta.full_name === "string" ? meta.full_name : "طالب"),
          p_phone:
            profile?.phone ??
            (typeof meta.phone === "string" ? meta.phone : null),
          p_grade_id: gradeRow.id,
          p_track_id: trackId,
          p_selected_elective_subject_id: electiveId,
        });
      }
    }

    const { data: school } = await supabase
      .from("schools")
      .select("slug")
      .eq("id", schoolId)
      .maybeSingle();

    if (school?.slug) {
      return ok({ redirectTo: `/s/${school.slug}/student` });
    }
  }

  return ok({ redirectTo: "/settings?setup=1" });
}

/**
 * Resends the signup confirmation Email OTP code cleanly.
 */
export async function resendSignupOtpAction(
  rawInput: z.infer<typeof resendOtpSchema>
): Promise<ActionResult<{ readonly sent: true }>> {
  const parsed = resendOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err("VALIDATION_ERROR", "البريد الإلكتروني غير صالح.");
  }

  const limit = await checkRateLimit(`auth:resend:${parsed.data.email.toLowerCase()}`);
  if (!limit.allowed) {
    return err("RATE_LIMITED", "يرجى الانتظار دقيقة قبل إعادة طلب الرمز.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
  });

  if (error) {
    return err("INTERNAL_ERROR", error.message || "تعذر إعادة إرسال رمز التحقق.");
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
  readonly schoolId: string | null;
  readonly schoolSlug: string | null;
  readonly fullName: string;
}

export async function getCurrentUserContext(): Promise<UserContext | null> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, full_name, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return null;
  }

  let schoolSlug: string | null = null;
  if (profile.school_id) {
    const { data: school } = await supabase
      .from("schools")
      .select("slug")
      .eq("id", profile.school_id)
      .maybeSingle();
    schoolSlug = school?.slug ?? null;
  }

  return {
    userId: user.id,
    role: profile.role,
    schoolId: profile.school_id,
    schoolSlug,
    fullName: profile.full_name,
  };
}

"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  School,
  User,
} from "lucide-react";
import type { K12SchoolCatalogItem } from "@/application/account/k12-catalog";
import {
  resendSignupOtpAction,
  signUpStudentWithOtpAction,
  verifySignupOtpAction,
} from "@/application/auth/actions";
import { AcademicCascadePicker } from "@/components/academic/AcademicCascadePicker";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

export interface RegisterClientProps {
  readonly initialGoogleEnabled?: boolean;
  readonly googleClientId?: string;
  readonly directRedirectReady?: boolean;
  readonly schoolsCatalog: readonly K12SchoolCatalogItem[];
}

/**
 * Full K-12 Egyptian Public Arabic Student Signup with cascading Stage -> System -> Grade -> Branch/Track -> Elective selector
 * followed by real 6-digit Gmail OTP verification before account activation.
 */
export function RegisterClient({
  initialGoogleEnabled = false,
  googleClientId,
  directRedirectReady = false,
  schoolsCatalog,
}: RegisterClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = React.useState<"form" | "otp">("form");
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [schoolId, setSchoolId] = React.useState(schoolsCatalog[0]?.id ?? "__other__");
  const [customSchoolNameAr, setCustomSchoolNameAr] = React.useState("");
  const activeSchool = React.useMemo(
    () =>
      (schoolId === "__other__"
        ? schoolsCatalog[0]
        : schoolsCatalog.find((s) => s.id === schoolId)) ??
      schoolsCatalog[0] ??
      null,
    [schoolsCatalog, schoolId]
  );

  const defaultGrade =
    activeSchool?.grades.find((g) => g.code === "SEC_2_BACC") ??
    activeSchool?.grades[0] ??
    null;

  const [selectedGradeId, setGradeId] = React.useState(defaultGrade?.id ?? "");
  const activeGrade = React.useMemo(
    () =>
      activeSchool?.grades.find((g) => g.id === selectedGradeId) ??
      activeSchool?.grades.find((g) => g.code === "SEC_2_BACC") ??
      activeSchool?.grades[0] ??
      null,
    [activeSchool, selectedGradeId]
  );
  const gradeId = activeGrade?.id ?? "";

  const [selectedTrackId, setTrackId] = React.useState(defaultGrade?.tracks[0]?.id ?? "");
  const activeTrack = React.useMemo(
    () =>
      activeGrade?.tracks.find((t) => t.id === selectedTrackId) ??
      activeGrade?.tracks[0] ??
      null,
    [activeGrade, selectedTrackId]
  );
  const trackId = activeTrack?.id ?? "";

  const [selectedElectiveId, setElectiveId] = React.useState<string>("");
  const electiveId = React.useMemo(() => {
    if (!activeTrack || activeTrack.electives.length === 0) return "";
    return (
      activeTrack.electives.find((e) => e.id === selectedElectiveId)?.id ??
      activeTrack.electives[0]?.id ??
      ""
    );
  }, [activeTrack, selectedElectiveId]);

  const [otpToken, setOtpToken] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = React.useState(0);
  const [cooldown, setCooldown] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [emailAlreadyExists, setEmailAlreadyExists] = React.useState(false);
  const turnstileRequired = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setEmailAlreadyExists(false);

    if (!schoolId || !gradeId || !trackId) {
      setErrorMessage("يرجى اختيار المدرسة والصف الدراسي.");
      return;
    }

    if (schoolId === "__other__" && customSchoolNameAr.trim().length < 3) {
      setErrorMessage("يرجى كتابة اسم مدرستك (٣ أحرف على الأقل).");
      return;
    }

    if (activeTrack && activeTrack.electives.length > 0 && !electiveId) {
      setErrorMessage("يرجى اختيار المادة التخصصية الواحدة الخاصة بهذا المسار.");
      return;
    }

    if (turnstileRequired && !turnstileToken) {
      setErrorMessage("يرجى إكمال التحقق الأمني (Cloudflare Turnstile) أولاً.");
      return;
    }

    setLoading(true);
    try {
      const result = await signUpStudentWithOtpAction({
        fullName,
        email,
        phone,
        password,
        schoolId,
        customSchoolNameAr:
          schoolId === "__other__" ? customSchoolNameAr.trim() : null,
        gradeId,
        trackId,
        selectedElectiveSubjectId:
          activeTrack && activeTrack.electives.length > 0 ? electiveId : null,
        turnstileToken: turnstileToken ?? undefined,
      });

      if (!result.ok) {
        setTurnstileReset((n) => n + 1);
        setErrorMessage(result.error.message);
        setEmailAlreadyExists(result.error.code === "CONFLICT");
        return;
      }

      setCooldown(45);
      setStep("otp");
      toast({
        title: "تم إرسال رمز التحقق",
        description: `تحقق من بريدك ${result.data.email} وأدخل الرمز لتفعيل الحساب.`,
        variant: "success",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      const result = await verifySignupOtpAction({
        email,
        token: otpToken,
      });
      if (!result.ok) {
        setErrorMessage(result.error.message);
        return;
      }
      toast({
        title: "تم تفعيل حسابك بنجاح ✓",
        description: "جاري نقلك إلى بوابتك الدراسية...",
        variant: "success",
      });
      router.push(result.data.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setResending(true);
    setErrorMessage(null);
    try {
      const res = await resendSignupOtpAction({ email });
      if (!res.ok) {
        setErrorMessage(res.error.message);
        return;
      }
      setCooldown(45);
      toast({ title: "تم إرسال رمز تحقق جديد إلى بريدك ✓", variant: "success" });
    } finally {
      setResending(false);
    }
  };

  return (
    <MotionReveal className="w-full max-w-[600px]">
      <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_60px_-20px_rgba(10,31,68,0.14)] sm:p-8 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex flex-col items-center text-center">
          <div className="art-pedestal flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl p-1">
            <Image
              src={step === "otp" ? "/images/step-attend-3d.webp" : "/images/role-student-3d.webp"}
              alt="إنشاء حساب طالب جديد"
              width={56}
              height={56}
              className="h-full w-full object-contain p-0.5"
              priority
            />
          </div>

          <Badge variant="gold" size="sm" className="mt-4">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>ابتدائي · إعدادي · ثانوي (عام وبكالوريا)</span>
          </Badge>

          <h1 className="mt-2.5 text-2xl font-extrabold text-[#011738] dark:text-white">
            {step === "otp" ? "تفعيل البريد" : "حساب طالب جديد"}
          </h1>
          {step === "otp" && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{email}</p>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {emailAlreadyExists && (
              <div className="flex flex-wrap items-center gap-2 border-t border-red-200/70 pt-2.5 dark:border-red-500/30">
                <Link
                  href={
                    email.trim()
                      ? `/login?email=${encodeURIComponent(email.trim())}`
                      : "/login"
                  }
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  تسجيل الدخول بهذا البريد
                </Link>
              </div>
            )}
          </div>
        )}

        {step === "otp" ? (
          <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-4">
            <Input
              label="رمز التحقق (٦ أرقام)"
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              value={otpToken}
              onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
              startIcon={<KeyRound className="h-5 w-5" />}
              className="text-center text-xl font-bold tracking-[0.28em]"
              disabled={loading}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loading}
              leftIcon={<CheckCircle2 className="h-5 w-5" />}
              className="min-h-[52px]"
            >
              تأكيد الرمز وتفعيل الحساب
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={cooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-[#2563EB] hover:underline disabled:opacity-50 dark:text-cyan-300"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", resending && "animate-spin")} />
                <span>
                  {cooldown > 0
                    ? `إعادة الإرسال بعد ${cooldown} ث`
                    : "إعادة إرسال رمز التحقق"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStep("form")}
                className="cursor-pointer font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                تعديل البيانات ←
              </button>
            </div>
          </form>
        ) : (
          <>
            {initialGoogleEnabled && (
              <div className="mt-5">
                <GoogleSignInButton
                  label="التسجيل باستخدام Google"
                  authMode="signup"
                  initialGoogleEnabled={initialGoogleEnabled}
                  googleClientId={googleClientId}
                  directRedirectReady={directRedirectReady}
                />
                <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                  <span>أو بالتسجيل اليدوي بالبريد والتحقق برمز OTP</span>
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="الاسم الثلاثي للطالب (كما بالمدرسة)"
                  type="text"
                  required
                  placeholder="اكتب اسمك الثلاثي بالكامل"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  startIcon={<User className="h-5 w-5" />}
                  disabled={loading}
                />

                <Input
                  label="رقم الهاتف المصري"
                  type="tel"
                  dir="ltr"
                  inputMode="numeric"
                  required
                  placeholder="01012345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  startIcon={<Phone className="h-5 w-5" />}
                  disabled={loading}
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="البريد الإلكتروني (لتلقي رمز التحقق)"
                  type="email"
                  dir="ltr"
                  required
                  placeholder="student@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  startIcon={<Mail className="h-5 w-5" />}
                  disabled={loading}
                />

                <Input
                  label="كلمة المرور (٨ أحرف على الأقل)"
                  type={showPassword ? "text" : "password"}
                  dir="ltr"
                  required
                  minLength={8}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  startIcon={<Lock className="h-5 w-5" />}
                  endAdornment={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                  disabled={loading}
                />
              </div>

              {/* School Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <School className="h-4 w-4 text-[#2563EB]" />
                  <span>المدرسة</span>
                </label>
                <select
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                  disabled={loading}
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-base font-medium text-[var(--text-primary)] focus:border-[#2563EB] focus:outline-none"
                >
                  {schoolsCatalog.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr} — {s.governorate}
                    </option>
                  ))}
                  <option value="__other__">أخرى (إضافة مدرستك)</option>
                </select>
                {schoolId === "__other__" && (
                  <Input
                    label="اسم مدرستك"
                    required
                    placeholder="اكتب اسم مدرستك بالكامل"
                    value={customSchoolNameAr}
                    onChange={(e) => setCustomSchoolNameAr(e.target.value)}
                    disabled={loading}
                  />
                )}
              </div>

              {/* Cascading 2026/2027 K-12 Stage -> System -> Grade -> Branch/Track -> Elective Picker */}
              {activeSchool && (
                <AcademicCascadePicker
                  grades={activeSchool.grades}
                  selectedGradeId={gradeId}
                  selectedTrackId={trackId}
                  selectedElectiveSubjectId={electiveId}
                  onChange={(next) => {
                    setGradeId(next.gradeId);
                    setTrackId(next.trackId);
                    setElectiveId(next.selectedElectiveSubjectId);
                  }}
                  disabled={loading}
                />
              )}

              <TurnstileWidget
                onToken={setTurnstileToken}
                resetSignal={turnstileReset}
                appearance="always"
              />

              <Button
                type="submit"
                variant="emerald"
                size="lg"
                fullWidth
                loading={loading}
                rightIcon={<ArrowLeft className="h-5 w-5" />}
                className="mt-1 min-h-[52px]"
              >
                إنشاء حساب
              </Button>
            </form>
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
          <Link
            href="/login"
            className="font-bold text-[#2563EB] hover:underline dark:text-cyan-300"
          >
            لديك حساب بالفعل؟ تسجيل الدخول ←
          </Link>
          <Link
            href="/teacher/register"
            className="font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            التسجيل كمعلم مادة ←
          </Link>
        </div>
      </div>
    </MotionReveal>
  );
}

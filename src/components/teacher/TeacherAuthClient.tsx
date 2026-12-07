"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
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
  signInWithPasswordAction,
  verifySignupOtpAction,
} from "@/application/auth/actions";
import { signUpTeacherWithOtpAction } from "@/application/teacher-portal/actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

export interface TeacherAuthClientProps {
  readonly mode: "login" | "register";
  readonly initialEmail?: string | null;
  readonly initialErrorCode?: string | null;
  readonly initialGoogleEnabled?: boolean;
  readonly googleClientId?: string;
  readonly directRedirectReady?: boolean;
  readonly schoolsCatalog?: readonly K12SchoolCatalogItem[];
}

const TEACHER_ERROR_MESSAGES: Record<string, string> = {
  missing_code: "تعذر استلام رمز المصادقة من Google.",
  oauth_failed: "تعذر تسجيل الدخول بحساب Google. حاول مجدداً أو سجّل بالبريد.",
  oauth_config: "إعدادات Google OAuth غير مكتملة على الخادم.",
  session_missing: "انتهت الجلسة، أعد تسجيل الدخول.",
  account_inactive: "الحساب غير مفعل حالياً.",
};

/**
 * Dedicated production Teacher Login & Teacher Registration (with Gmail 6-digit OTP verification).
 */
export function TeacherAuthClient({
  mode,
  initialEmail = null,
  initialErrorCode = null,
  initialGoogleEnabled = false,
  googleClientId,
  directRedirectReady = false,
  schoolsCatalog = [],
}: TeacherAuthClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = React.useState<"form" | "otp">("form");
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState(initialEmail ?? "");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [specialtyAr, setSpecialtyAr] = React.useState("");
  const [qualificationsAr, setQualificationsAr] = React.useState("");
  const [experienceYears, setExperienceYears] = React.useState("3");
  const [targetSchoolId, setTargetSchoolId] = React.useState(
    schoolsCatalog[0]?.id ?? ""
  );
  const [customSchoolNameAr, setCustomSchoolNameAr] = React.useState("");
  const [applicationNoteAr, setApplicationNoteAr] = React.useState("");

  const [otpToken, setOtpToken] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = React.useState(0);
  const [cooldown, setCooldown] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    initialErrorCode ? (TEACHER_ERROR_MESSAGES[initialErrorCode] ?? null) : null
  );
  const [emailAlreadyExists, setEmailAlreadyExists] = React.useState(false);
  const turnstileRequired = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      const res = await signInWithPasswordAction({ email, password });
      if (!res.ok) {
        setErrorMessage(res.error.message);
        return;
      }
      toast({
        title: "تم تسجيل الدخول",
        variant: "success",
      });
      router.push(res.data.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setEmailAlreadyExists(false);
    if (turnstileRequired && !turnstileToken) {
      setErrorMessage("يرجى إكمال التحقق الأمني (Cloudflare Turnstile) أولاً.");
      return;
    }
    setLoading(true);
    try {
      const res = await signUpTeacherWithOtpAction({
        fullName,
        email,
        phone,
        password,
        specialtyAr,
        qualificationsAr,
        experienceYears: Number(experienceYears) || 0,
        targetSchoolId: targetSchoolId || null,
        customSchoolNameAr:
          targetSchoolId === "__other__" ? customSchoolNameAr.trim() : null,
        applicationNoteAr: applicationNoteAr.trim() || null,
        turnstileToken: turnstileToken ?? undefined,
      });

      if (!res.ok) {
        setTurnstileReset((n) => n + 1);
        setErrorMessage(res.error.message);
        setEmailAlreadyExists(res.error.code === "CONFLICT");
        return;
      }

      setCooldown(45);
      setStep("otp");
      toast({
        title: "أُرسل رمز التحقق",
        description: res.data.email,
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
      const res = await verifySignupOtpAction({
        email,
        token: otpToken,
      });
      if (!res.ok) {
        setErrorMessage(res.error.message);
        return;
      }
      toast({
        title: "تم تفعيل الحساب",
        variant: "success",
      });
      router.push("/teacher");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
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
      toast({ title: "أُعيد إرسال الرمز", variant: "success" });
    } finally {
      setResending(false);
    }
  };

  return (
    <MotionReveal className="w-full max-w-[540px]">
      <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_60px_-20px_rgba(10,31,68,0.14)] sm:p-8 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex flex-col items-center text-center">
          <div className="art-pedestal flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl p-1">
            <Image
              src={
                step === "otp"
                  ? "/images/step-attend-3d.webp"
                  : "/images/role-teacher-3d.webp"
              }
              alt="بوابة المعلم"
              width={64}
              height={64}
              className="h-full w-full object-contain p-0.5"
              priority
            />
          </div>

          <Badge variant="gold" size="sm" className="mt-4">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>بوابة المعلم · التعليم العام المصري</span>
          </Badge>

          <h1 className="mt-2.5 text-2xl font-extrabold text-[#011738] dark:text-white">
            {step === "otp"
              ? "تفعيل البريد الإلكتروني"
              : mode === "login"
                ? "تسجيل دخول المعلم"
                : "إنشاء حساب معلم"}
          </h1>
          {step === "otp" && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{email}</p>
          )}
        </div>

        {step === "form" && (
          <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-1">
            <Link
              href="/teacher/login"
              className={cn(
                "flex min-h-[42px] items-center justify-center rounded-xl text-sm font-bold transition-colors",
                mode === "login"
                  ? "bg-[var(--bg-surface)] text-[#0B63CE] shadow-xs dark:text-cyan-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              دخول
            </Link>
            <Link
              href="/teacher/register"
              className={cn(
                "flex min-h-[42px] items-center justify-center rounded-xl text-sm font-bold transition-colors",
                mode === "register"
                  ? "bg-[var(--bg-surface)] text-emerald-700 shadow-xs dark:text-emerald-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              حساب جديد
            </Link>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {emailAlreadyExists && mode === "register" && (
              <div className="flex flex-wrap items-center gap-2 border-t border-red-200/70 pt-2.5 dark:border-red-500/30">
                <Link
                  href={
                    email.trim()
                      ? `/teacher/login?email=${encodeURIComponent(email.trim())}`
                      : "/teacher/login"
                  }
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  تسجيل الدخول بهذا البريد
                </Link>
                {initialGoogleEnabled && directRedirectReady && (
                  <a
                    href="/api/auth/google-login?role=teacher&next=/teacher"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    الدخول بحساب Google كمعلم
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {step === "otp" ? (
          <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-4">
            <Input
              label="رمز التحقق"
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              value={otpToken}
              onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
              startAdornment={<KeyRound className="h-5 w-5" />}
              className="text-center text-xl font-bold tracking-[0.28em]"
              disabled={loading}
            />

            <Button
              type="submit"
              variant="emerald"
              size="lg"
              fullWidth
              loading={loading}
              leftIcon={<CheckCircle2 className="h-5 w-5" />}
              className="min-h-[52px]"
            >
              تأكيد
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={cooldown > 0 || resending}
                onClick={handleResend}
                className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-[#2563EB] hover:underline disabled:opacity-50 dark:text-cyan-300"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", resending && "animate-spin")} />
                <span>
                  {cooldown > 0 ? `${cooldown} ث` : "إعادة الإرسال"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStep("form")}
                className="cursor-pointer font-semibold text-[var(--text-muted)]"
              >
                رجوع
              </button>
            </div>
          </form>
        ) : mode === "login" ? (
          <>
            {initialGoogleEnabled && (
              <div className="mt-5">
                <GoogleSignInButton
                  label="المتابعة باستخدام Google"
                  nextPath="/teacher"
                  roleIntent="teacher"
                  initialGoogleEnabled={initialGoogleEnabled}
                  googleClientId={googleClientId}
                  directRedirectReady={directRedirectReady}
                />
                <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                  <span>أو بالبريد</span>
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-4 flex flex-col gap-3.5">
              <Input
                label="البريد الإلكتروني"
                type="email"
                dir="ltr"
                autoComplete="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                startAdornment={<Mail className="h-5 w-5" />}
                disabled={loading}
              />

              <Input
                label="كلمة المرور"
                type={showPassword ? "text" : "password"}
                dir="ltr"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                startAdornment={<Lock className="h-5 w-5" />}
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)]"
                    aria-label={showPassword ? "إخفاء" : "إظهار"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
                disabled={loading}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={loading}
                className="mt-1 min-h-[50px]"
              >
                دخول
              </Button>
            </form>
          </>
        ) : (
          <>
            {initialGoogleEnabled && (
              <div className="mt-5">
                <GoogleSignInButton
                  label="التسجيل السريع باستخدام Google كمعلم"
                  nextPath="/teacher"
                  roleIntent="teacher"
                  authMode="signup"
                  initialGoogleEnabled={initialGoogleEnabled}
                  googleClientId={googleClientId}
                  directRedirectReady={directRedirectReady}
                />
                <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                  <span>أو بالتسجيل اليدوي بالبريد</span>
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                </div>
              </div>
            )}

            <form onSubmit={handleRegister} className="mt-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="الاسم الكامل"
                required
                placeholder="الاسم الثلاثي"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                startAdornment={<User className="h-5 w-5" />}
                disabled={loading}
              />

              <Input
                label="رقم الهاتف"
                type="tel"
                dir="ltr"
                inputMode="numeric"
                required
                placeholder="01012345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                startAdornment={<Phone className="h-5 w-5" />}
                disabled={loading}
              />

              <Input
                label="البريد الإلكتروني"
                type="email"
                dir="ltr"
                autoComplete="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                startAdornment={<Mail className="h-5 w-5" />}
                disabled={loading}
              />

              <Input
                label="كلمة المرور"
                type={showPassword ? "text" : "password"}
                dir="ltr"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                startAdornment={<Lock className="h-5 w-5" />}
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)]"
                    aria-label={showPassword ? "إخفاء" : "إظهار"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
                disabled={loading}
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label="التخصص"
                  required
                  list="bacc-official-subjects"
                  placeholder="مثال: البرمجة والذكاء الاصطناعي"
                  value={specialtyAr}
                  onChange={(e) => setSpecialtyAr(e.target.value)}
                  startAdornment={<BookOpen className="h-5 w-5" />}
                  disabled={loading}
                />
                <datalist id="bacc-official-subjects">
                  <option value="اللغة العربية" />
                  <option value="اللغة الأجنبية الأولى" />
                  <option value="التاريخ المصري" />
                  <option value="الفيزياء" />
                  <option value="الرياضيات" />
                  <option value="الكيمياء" />
                  <option value="البرمجة والذكاء الاصطناعي" />
                  <option value="المحاسبة" />
                  <option value="إدارة الأعمال" />
                  <option value="علم النفس" />
                  <option value="اللغة الفرنسية" />
                  <option value="اللغة الألمانية" />
                  <option value="اللغة الإيطالية" />
                  <option value="الثقافة المالية" />
                  <option value="التربية الرياضية" />
                </datalist>
              </div>

              <Input
                label="سنوات الخبرة"
                type="number"
                min={0}
                max={50}
                dir="ltr"
                required
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                disabled={loading}
              />
            </div>

            <Input
              label="المؤهل العلمي"
              required
              placeholder="بكالوريوس علوم وتربية"
              value={qualificationsAr}
              onChange={(e) => setQualificationsAr(e.target.value)}
              startAdornment={<Award className="h-5 w-5" />}
              disabled={loading}
            />

            <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3.5">
              <label className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                <School className="h-4 w-4 text-[#2563EB]" />
                <span>المدرسة (اختياري)</span>
              </label>
              <select
                value={targetSchoolId}
                onChange={(e) => setTargetSchoolId(e.target.value)}
                disabled={loading}
                className="min-h-[46px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">تخطي الآن</option>
                {schoolsCatalog.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nameAr} — {s.governorate}
                  </option>
                ))}
                <option value="__other__">أخرى (إضافة مدرستك)</option>
              </select>

              {targetSchoolId === "__other__" && (
                <Input
                  label="اسم المدرسة"
                  required
                  placeholder="اكتب اسم المدرسة بالكامل"
                  value={customSchoolNameAr}
                  onChange={(e) => setCustomSchoolNameAr(e.target.value)}
                  disabled={loading}
                />
              )}

              <Input
                label="نبذة مختصرة (اختياري)"
                placeholder="ملخص الخبرة التدريسية"
                value={applicationNoteAr}
                onChange={(e) => setApplicationNoteAr(e.target.value)}
                disabled={loading}
              />
            </div>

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
              className="mt-1 min-h-[52px]"
            >
              <span>إنشاء حساب</span>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </form>
          </>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4 text-xs">
          <Link href="/login" className="font-bold text-[#2563EB] hover:underline dark:text-cyan-300">
            دخول الطلاب
          </Link>
          <Link href="/" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
        </div>
      </div>
    </MotionReveal>
  );
}

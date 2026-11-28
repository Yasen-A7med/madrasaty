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
  Sparkles,
  User,
} from "lucide-react";
import type { AccountSchoolCatalogItem } from "@/application/account/actions";
import {
  resendSignupOtpAction,
  signInDemoRoleAction,
  signInWithPasswordAction,
  verifySignupOtpAction,
} from "@/application/auth/actions";
import { signUpTeacherWithOtpAction } from "@/application/teacher-portal/actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

export interface TeacherAuthClientProps {
  readonly mode: "login" | "register";
  readonly initialGoogleEnabled?: boolean;
  readonly schoolsCatalog?: readonly AccountSchoolCatalogItem[];
}

/**
 * Dedicated Teacher Login & Teacher Registration (with Email OTP & initial school request)
 * leading to the multi-school /teacher portal.
 */
export function TeacherAuthClient({
  mode,
  initialGoogleEnabled = false,
  schoolsCatalog = [],
}: TeacherAuthClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = React.useState<"form" | "otp">("form");
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [specialtyAr, setSpecialtyAr] = React.useState("");
  const [qualificationsAr, setQualificationsAr] = React.useState("");
  const [experienceYears, setExperienceYears] = React.useState("3");
  const [targetSchoolId, setTargetSchoolId] = React.useState(
    schoolsCatalog[0]?.id ?? ""
  );
  const [applicationNoteAr, setApplicationNoteAr] = React.useState("");

  const [otpToken, setOtpToken] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [demoLoading, setDemoLoading] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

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
        title: "مرحباً بك في بوابة المعلم",
        description: "تم تسجيل الدخول بنجاح.",
        variant: "success",
      });
      router.push(res.data.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleDemoTeacher = async () => {
    setErrorMessage(null);
    setDemoLoading(true);
    try {
      const res = await signInDemoRoleAction({ roleKey: "teacher_101" });
      if (!res.ok) {
        setErrorMessage(res.error.message);
        return;
      }
      toast({
        title: "تم الدخول بحساب المعلم التجريبي",
        variant: "success",
      });
      router.push("/teacher");
      router.refresh();
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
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
        applicationNoteAr: applicationNoteAr.trim() || null,
      });

      if (!res.ok) {
        setErrorMessage(res.error.message);
        return;
      }

      setCooldown(45);
      setStep("otp");
      toast({
        title: "تم إرسال رمز التحقق للمعلم",
        description: `أدخل الرمز المرسل إلى ${res.data.email} لتفعيل الحساب.`,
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
        title: "تم تفعيل حساب المعلم بنجاح ✓",
        description: "يمكنك الآن التقديم على المدارس ومتابعة حالة الاعتماد.",
        variant: "success",
      });
      router.push("/teacher");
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
      toast({ title: "تم إرسال رمز تحقق جديد ✓", variant: "success" });
    } finally {
      setResending(false);
    }
  };

  return (
    <MotionReveal className="w-full max-w-[580px]">
      <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_60px_-20px_rgba(10,31,68,0.14)] sm:p-8 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex flex-col items-center text-center">
          <div className="art-pedestal flex h-18 w-18 items-center justify-center rounded-2xl p-2">
            <Image
              src={
                step === "otp"
                  ? "/images/step-attend-3d.webp"
                  : "/images/role-teacher-3d.webp"
              }
              alt="بوابة المعلم"
              width={64}
              height={64}
              className="h-full w-full object-contain"
              priority
            />
          </div>

          <Badge variant="success" size="sm" className="mt-4">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>بوابة المعلم متعددة المدارس · تانية ثانوي بكالوريا</span>
          </Badge>

          <h1 className="mt-2.5 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
            {step === "otp"
              ? "تفعيل حساب المعلم عبر البريد (OTP)"
              : mode === "login"
                ? "تسجيل دخول المعلم"
                : "إنشاء حساب معلم جديد"}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {step === "otp"
              ? `أدخل رمز التحقق الرقمي المرسل إلى ${email}`
              : mode === "login"
                ? "ادخل لمتابعة مدارسك المعتمدة والتقديم للعمل في مدارس جديدة"
                : "سجّل بياناتك المهنية وتخصصك في البكالوريا للتقديم في المدارس"}
          </p>
        </div>

        {/* Mode Switcher */}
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
              دخول المعلم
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
              تسجيل معلم جديد
            </Link>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === "otp" ? (
          <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-4">
            <Input
              label="رمز التحقق المرسل إلى البريد الإلكتروني"
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              value={otpToken}
              onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, "").slice(0, 8))}
              startIcon={<KeyRound className="h-5 w-5" />}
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
            >
              تأكيد الرمز ودخول بوابة المدارس
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={cooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-[#2563EB] hover:underline disabled:opacity-50 dark:text-cyan-300"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", resending && "animate-spin")} />
                <span>
                  {cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ث` : "إعادة إرسال الرمز"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStep("form")}
                className="cursor-pointer font-semibold text-[var(--text-muted)]"
              >
                تعديل البيانات ←
              </button>
            </div>
          </form>
        ) : mode === "login" ? (
          <>
            {initialGoogleEnabled && (
              <div className="mt-5">
                <GoogleSignInButton nextPath="/teacher" />
                <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                  <span>أو ببريد المعلم المسجل</span>
                  <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-4 flex flex-col gap-3.5">
              <Input
                label="البريد الإلكتروني"
                type="email"
                dir="ltr"
                required
                placeholder="teacher@school.edu.eg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                startIcon={<Mail className="h-5 w-5" />}
                disabled={loading || demoLoading}
              />

              <Input
                label="كلمة المرور"
                type={showPassword ? "text" : "password"}
                dir="ltr"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                startIcon={<Lock className="h-5 w-5" />}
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
                disabled={loading || demoLoading}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={loading}
                disabled={demoLoading}
                className="mt-1 min-h-[50px]"
              >
                دخول بوابة المعلم
              </Button>
            </form>

            <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
              <Button
                type="button"
                variant="outline"
                size="md"
                fullWidth
                loading={demoLoading}
                onClick={handleDemoTeacher}
                leftIcon={<Sparkles className="h-4 w-4 text-emerald-600" />}
              >
                تجربة حساب معلم معتمد (T-101)
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="الاسم الكامل للمعلم"
                required
                placeholder="أ. محمد عبد الرحمن"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                startIcon={<User className="h-5 w-5" />}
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
                placeholder="teacher@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                startIcon={<Mail className="h-5 w-5" />}
                disabled={loading}
              />

              <Input
                label="كلمة المرور (٨ أحرف فأكثر)"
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
                  label="التخصص الدراسي"
                  required
                  placeholder="مثال: الفيزياء — بكالوريا"
                  value={specialtyAr}
                  onChange={(e) => setSpecialtyAr(e.target.value)}
                  startIcon={<BookOpen className="h-5 w-5" />}
                  disabled={loading}
                />
              </div>

              <Input
                label="سنوات الخبرة"
                type="number"
                dir="ltr"
                min={0}
                max={50}
                required
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                disabled={loading}
              />
            </div>

            <Input
              label="المؤهل العلمي والدرجة"
              required
              placeholder="مثال: بكالوريوس علوم وتربية · ماجستير فيزياء"
              value={qualificationsAr}
              onChange={(e) => setQualificationsAr(e.target.value)}
              startIcon={<Award className="h-5 w-5" />}
              disabled={loading}
            />

            {schoolsCatalog.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4">
                <label className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <School className="h-4 w-4 text-[#2563EB]" />
                  <span>التقديم المبدئي لمدرسة (يمكنك التقديم لمدارس أخرى لاحقاً)</span>
                </label>
                <select
                  value={targetSchoolId}
                  onChange={(e) => setTargetSchoolId(e.target.value)}
                  disabled={loading}
                  className="min-h-[46px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)]"
                >
                  <option value="">تخطي الآن والتصفح من داخل البوابة</option>
                  {schoolsCatalog.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr} — {s.governorate}
                    </option>
                  ))}
                </select>
                {targetSchoolId && (
                  <Input
                    label="نبذة أو رسالة لإدارة المدرسة (اختياري)"
                    placeholder="خبرتي في تدريس الصف الثاني الثانوي بنظام البكالوريا..."
                    value={applicationNoteAr}
                    onChange={(e) => setApplicationNoteAr(e.target.value)}
                    disabled={loading}
                  />
                )}
              </div>
            )}

            <Button
              type="submit"
              variant="emerald"
              size="lg"
              fullWidth
              loading={loading}
              rightIcon={<ArrowLeft className="h-5 w-5" />}
              className="mt-1 min-h-[52px]"
            >
              إرسال رمز التحقق وإنشاء حساب المعلم
            </Button>
          </form>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
          <Link
            href="/login"
            className="font-bold text-[#2563EB] hover:underline dark:text-cyan-300"
          >
            دخول الطلاب وإدارة المدرسة ←
          </Link>
          <Link
            href="/"
            className="font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </MotionReveal>
  );
}

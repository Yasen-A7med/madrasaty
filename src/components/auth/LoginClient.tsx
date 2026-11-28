"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Sparkles,
} from "lucide-react";
import {
  signInDemoRoleAction,
  signInWithPasswordAction,
  type DemoRoleKey,
} from "@/application/auth/actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

interface DemoAccountCard {
  readonly roleKey: DemoRoleKey;
  readonly labelAr: string;
  readonly hintAr: string;
  readonly artwork: string;
  readonly accentClass: string;
}

const DEMO_ROLE_CARDS: readonly DemoAccountCard[] = [
  {
    roleKey: "student_201",
    labelAr: "طالب الهندسة",
    hintAr: "تانية ثانوي · مسار الهندسة",
    artwork: "/images/role-student-3d.webp",
    accentClass:
      "border-[#2563EB]/25 bg-blue-50/60 hover:border-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/12",
  },
  {
    roleKey: "student_202",
    labelAr: "طالب الآداب",
    hintAr: "تانية ثانوي · آداب ولغة ثانية",
    artwork: "/images/track-arts.webp",
    accentClass:
      "border-cyan-500/25 bg-cyan-50/60 hover:border-cyan-500 dark:border-cyan-500/30 dark:bg-cyan-500/12",
  },
  {
    roleKey: "teacher_101",
    labelAr: "معلم المادة",
    hintAr: "بوابة المدارس والحصص والمحاضرات",
    artwork: "/images/role-teacher-3d.webp",
    accentClass:
      "border-emerald-600/25 bg-emerald-50/60 hover:border-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/12",
  },
  {
    roleKey: "school_admin",
    labelAr: "إدارة المدرسة",
    hintAr: "اعتماد المعلمين وإدارة القاعات",
    artwork: "/images/role-admin-3d.webp",
    accentClass:
      "border-amber-600/25 bg-amber-50/60 hover:border-amber-600 dark:border-amber-500/30 dark:bg-amber-500/12",
  },
];

const ERROR_MESSAGES: Record<string, string> = {
  missing_code: "لم يتم استلام رمز المصادقة من Google. أعد المحاولة مرة أخرى.",
  oauth_failed: "تعذر إتمام تسجيل الدخول بحساب Google. تأكد من الإعدادات أو حاول مجدداً.",
  session_missing: "انتهت الجلسة المؤقتة، يرجى تسجيل الدخول مرة أخرى.",
  account_inactive: "هذا الحساب موقوف مؤقتاً من قِبل الإدارة.",
};

export interface LoginClientProps {
  readonly initialGoogleEnabled?: boolean;
  readonly initialErrorCode?: string | null;
}

/**
 * Clean calm-minimalist login experience supporting email/password, Google OAuth,
 * Teacher doorway shortcut, and Baccalaureate role demo cards.
 */
export function LoginClient({
  initialGoogleEnabled = false,
  initialErrorCode = null,
}: LoginClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingRole, setLoadingRole] = React.useState<DemoRoleKey | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    initialErrorCode ? (ERROR_MESSAGES[initialErrorCode] ?? null) : null
  );

  const handlePasswordSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      const result = await signInWithPasswordAction({ email, password });
      if (!result.ok) {
        setErrorMessage(result.error.message);
        return;
      }
      toast({
        title: "أهلاً بك في مُدَرَّج",
        description: "تم تسجيل الدخول بنجاح.",
        variant: "success",
      });
      router.push(result.data.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async (roleKey: DemoRoleKey, labelAr: string) => {
    setErrorMessage(null);
    setLoadingRole(roleKey);
    try {
      const result = await signInDemoRoleAction({ roleKey });
      if (!result.ok) {
        setErrorMessage(result.error.message);
        toast({
          title: "تعذر الدخول",
          description: result.error.message,
          variant: "error",
        });
        return;
      }
      toast({
        title: `مرحباً (${labelAr})`,
        description: "تم تسجيل الدخول بنجاح.",
        variant: "success",
      });
      router.push(result.data.redirectTo);
      router.refresh();
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <MotionReveal className="w-full max-w-[500px]">
      <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_60px_-20px_rgba(10,31,68,0.14)] sm:p-8 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex flex-col items-center text-center">
          <div className="art-pedestal flex h-18 w-18 items-center justify-center rounded-2xl p-2">
            <Image
              src="/images/modarrag-mark.webp"
              alt="شعار مُدَرَّج"
              width={56}
              height={56}
              className="h-full w-full object-contain"
              priority
            />
          </div>

          <Badge variant="info" size="sm" className="mt-4">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>الصف الثاني الثانوي — البكالوريا المصرية</span>
          </Badge>

          <h1 className="mt-2.5 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
            تسجيل الدخول إلى مُدَرَّج
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            أدخل بياناتك أو سجّل بحساب Google للوصول الفوري
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {initialGoogleEnabled && (
          <div className="mt-5">
            <GoogleSignInButton />
            <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
              <span>أو بالبريد الإلكتروني</span>
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>
          </div>
        )}

        <form onSubmit={handlePasswordSignIn} className="mt-4 flex flex-col gap-3.5">
          <Input
            label="البريد الإلكتروني"
            type="email"
            dir="ltr"
            required
            placeholder="name@school.edu.eg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            startIcon={<Mail className="h-5 w-5" />}
            disabled={loading || loadingRole !== null}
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
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            disabled={loading || loadingRole !== null}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            disabled={loadingRole !== null}
            className="mt-1 min-h-[50px]"
          >
            دخول إلى المنصة
          </Button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            href="/register"
            className={buttonVariants({ variant: "outline", size: "sm", fullWidth: true })}
          >
            حساب طالب جديد
          </Link>
          <Link
            href="/teacher/login"
            className={buttonVariants({ variant: "outline", size: "sm", fullWidth: true })}
          >
            دخول وتسجيل المعلمين
          </Link>
        </div>

        {/* Demo Accounts Switcher (Student Engineering, Student Arts, Teacher, School Admin — NO super_admin) */}
        <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
          <div className="mb-3 flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-cyan-400" />
            <span>دخول تجريبي سريع للمدرسة</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {DEMO_ROLE_CARDS.map((card) => {
              const isBusy = loadingRole === card.roleKey;
              return (
                <button
                  key={card.roleKey}
                  type="button"
                  onClick={() => handleDemoSignIn(card.roleKey, card.labelAr)}
                  disabled={loading || loadingRole !== null}
                  className={cn(
                    "group flex min-h-[72px] cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-right transition-all duration-150 active:scale-[0.98] disabled:opacity-60",
                    card.accentClass
                  )}
                >
                  <div className="art-pedestal h-11 w-11 shrink-0 overflow-hidden rounded-xl p-1">
                    <Image
                      src={card.artwork}
                      alt={card.labelAr}
                      width={44}
                      height={44}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                      {isBusy ? "جاري الدخول..." : card.labelAr}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {card.hintAr}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </MotionReveal>
  );
}

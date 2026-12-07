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
} from "lucide-react";
import { signInWithPasswordAction } from "@/application/auth/actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";

const ERROR_MESSAGES: Record<string, string> = {
  missing_code: "تعذر استلام رمز المصادقة من Google.",
  oauth_failed: "تعذر تسجيل الدخول بحساب Google.",
  oauth_config: "يرجى إكمال بيانات GOOGLE_CLIENT_SECRET في الخادم لاستخدام التحويل المباشر.",
  session_missing: "انتهت الجلسة، أعد تسجيل الدخول.",
  account_inactive: "الحساب غير مفعل حالياً.",
};

export interface LoginClientProps {
  readonly initialGoogleEnabled?: boolean;
  readonly googleClientId?: string;
  readonly directRedirectReady?: boolean;
  readonly initialErrorCode?: string | null;
  readonly initialEmail?: string | null;
  readonly nextPath?: string | null;
}

/**
 * Production minimalist Login experience: email/password & Google OAuth only.
 */
export function LoginClient({
  initialGoogleEnabled = false,
  googleClientId,
  directRedirectReady = false,
  initialErrorCode = null,
  initialEmail = null,
  nextPath = null,
}: LoginClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [email, setEmail] = React.useState(initialEmail ?? "");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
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
        title: "تم تسجيل الدخول",
        variant: "success",
      });
      router.push(nextPath ?? result.data.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <MotionReveal className="w-full max-w-[460px]">
      <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_60px_-20px_rgba(1,23,56,0.14)] sm:p-8 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex flex-col items-center text-center">
          <div className="art-pedestal flex h-16 w-16 items-center justify-center rounded-full p-1.5 ring-1 ring-[#C98718]/45">
            <Image
              src="/images/madrasaty-mark.webp"
              alt="شعار منصة مدرستي"
              width={56}
              height={56}
              className="h-full w-full rounded-full object-contain"
              priority
            />
          </div>

          <Badge variant="gold" size="sm" className="mt-4">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>منصة مدرستي · التعليم العام المصري</span>
          </Badge>

          <h1 className="mt-2.5 text-2xl font-extrabold text-[#011738] dark:text-white">
            تسجيل الدخول
          </h1>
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
            <GoogleSignInButton
              initialGoogleEnabled={initialGoogleEnabled}
              googleClientId={googleClientId}
              directRedirectReady={directRedirectReady}
              nextPath={nextPath ?? undefined}
            />
            <div className="my-5 flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
              <span>أو بالبريد</span>
              <span className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>
          </div>
        )}

        <form onSubmit={handlePasswordSignIn} className="mt-4 flex flex-col gap-3.5">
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
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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

        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-4">
          <Link
            href="/register"
            className={buttonVariants({ variant: "outline", size: "sm", fullWidth: true })}
          >
            حساب طالب
          </Link>
          <Link
            href="/teacher/login"
            className={buttonVariants({ variant: "outline", size: "sm", fullWidth: true })}
          >
            بوابة المعلم
          </Link>
        </div>
      </div>
    </MotionReveal>
  );
}

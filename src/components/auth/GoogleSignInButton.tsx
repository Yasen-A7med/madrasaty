"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { createSupabaseBrowserClient } from "@/infrastructure/supabase/client";
import { resolveBrowserAuthOrigin } from "@/lib/auth-origin";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            ux_mode?: "popup" | "redirect";
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

export interface GoogleSignInButtonProps {
  readonly label?: string;
  readonly nextPath?: string;
  readonly roleIntent?: "student" | "teacher";
  readonly authMode?: "login" | "signup";
  readonly initialGoogleEnabled?: boolean;
  readonly googleClientId?: string;
  readonly directRedirectReady?: boolean;
  readonly className?: string;
}

/**
 * Progressive Google OAuth button supporting:
 * 1) Direct redirect flow (/api/auth/google-login -> /api/auth/google-callback) when GOOGLE_CLIENT_SECRET is set.
 * 2) Direct GIS Popup flow when NEXT_PUBLIC_GOOGLE_GIS_READY=true (displays madrasaty-eg.vercel.app directly).
 * 3) Immediate working Supabase OAuth PKCE fallback while Google Cloud redirects are pending update.
 */
export function GoogleSignInButton({
  label = "المتابعة باستخدام Google",
  nextPath,
  roleIntent,
  authMode = "login",
  googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "689065381474-qj0gf6arua6s2vlm9pkp3bt4nkq793sl.apps.googleusercontent.com",
  directRedirectReady = false,
  className,
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const { toast } = useToast();
  const gsiContainerRef = React.useRef<HTMLDivElement>(null);
  const [loading, setLoading] = React.useState(false);
  const [gsiReady, setGsiReady] = React.useState(false);
  const [setupHint, setSetupHint] = React.useState<string | null>(null);

  const useGisPopup =
    !directRedirectReady &&
    process.env.NEXT_PUBLIC_GOOGLE_GIS_READY === "true" &&
    Boolean(googleClientId);

  const handlePopupCredential = React.useCallback(
    async (credential: string) => {
      setLoading(true);
      setSetupHint(null);
      try {
        const res = await fetch("/api/auth/google-callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken: credential,
            next: nextPath,
            roleIntent,
          }),
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          redirectTo?: string;
          message?: string;
        };
        if (!res.ok || !payload.ok) {
          const msg = payload.message || "تعذر إتمام تسجيل الدخول بحساب Google.";
          setSetupHint(msg);
          toast({
            title: "تعذر تسجيل الدخول عبر Google",
            description: msg,
            variant: "error",
          });
          return;
        }
        toast({ title: "تم تسجيل الدخول بحساب Google ✓", variant: "success" });
        router.push(payload.redirectTo || "/");
        router.refresh();
      } catch {
        toast({
          title: "تعذر الاتصال بالخادم",
          description: "يرجى المحاولة مرة أخرى بعد لحظات.",
          variant: "error",
        });
      } finally {
        setLoading(false);
      }
    },
    [nextPath, roleIntent, router, toast]
  );

  React.useEffect(() => {
    if (!useGisPopup || typeof window === "undefined") {
      return;
    }

    let cancelled = false;

    const initGsi = () => {
      if (cancelled || !window.google?.accounts?.id || !gsiContainerRef.current) {
        return;
      }
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        ux_mode: "popup",
        callback: (response) => {
          if (!response?.credential) {
            toast({
              title: "لم يتم استلام بيانات المصادقة من Google",
              variant: "error",
            });
            return;
          }
          void handlePopupCredential(response.credential);
        },
      });

      gsiContainerRef.current.innerHTML = "";
      const width = Math.min(
        380,
        Math.max(260, gsiContainerRef.current.clientWidth || 340)
      );
      window.google.accounts.id.renderButton(gsiContainerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "center",
        locale: "ar",
        width,
      });
      setGsiReady(true);
    };

    if (window.google?.accounts?.id) {
      initGsi();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src="https://accounts.google.com/gsi/client"]'
      );
      if (existingScript) {
        existingScript.addEventListener("load", initGsi, { once: true });
      } else {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = initGsi;
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [useGisPopup, googleClientId, handlePopupCredential, toast]);

  const handleStandardClick = async () => {
    setLoading(true);
    setSetupHint(null);

    if (directRedirectReady) {
      const endpoint =
        authMode === "signup" ? "/api/auth/google-signup" : "/api/auth/google-login";
      const loginUrl = new URL(endpoint, window.location.origin);
      if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
        loginUrl.searchParams.set("next", nextPath);
      }
      if (roleIntent === "teacher") {
        loginUrl.searchParams.set("role", "teacher");
      }
      window.location.href = loginUrl.toString();
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL("/auth/callback", resolveBrowserAuthOrigin());
      if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
        callbackUrl.searchParams.set("next", nextPath);
      }
      if (roleIntent === "teacher") {
        callbackUrl.searchParams.set("role", "teacher");
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        toast({
          title: "تعذر فتح تسجيل الدخول عبر Google",
          description: error.message,
          variant: "error",
        });
        setLoading(false);
      }
    } catch {
      toast({
        title: "تعذر الاتصال بالخادم",
        description: "يرجى المحاولة مرة أخرى بعد لحظات.",
        variant: "error",
      });
      setLoading(false);
    }
  };

  if (useGisPopup) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div
          className={cn(
            "relative flex min-h-[48px] w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white p-1 shadow-xs",
            loading && "pointer-events-none opacity-65",
            className
          )}
        >
          <div
            ref={gsiContainerRef}
            className="flex min-h-[42px] w-full items-center justify-center"
          />
          {!gsiReady && !loading && (
            <span className="text-xs font-semibold text-slate-600">{label}</span>
          )}
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-white/90 text-sm font-bold text-[#0A1F44]">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
              <span>جاري التحقق...</span>
            </div>
          )}
        </div>

        {setupHint && (
          <p className="w-full rounded-xl border border-amber-300/70 bg-amber-50/90 px-3.5 py-2 text-xs font-medium leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
            {setupHint}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={handleStandardClick}
        disabled={loading}
        className={cn(
          "group relative inline-flex min-h-[50px] w-full items-center justify-center gap-3 rounded-xl border border-[#0A1F44]/15 bg-white px-5 text-base font-bold text-[#0A1F44] shadow-xs transition-all duration-200 cursor-pointer",
          "hover:-translate-y-0.5 hover:border-[#2563EB]/45 hover:shadow-md active:scale-[0.98]",
          "dark:border-white/15 dark:bg-white/95 dark:text-[#0A1F44]",
          "disabled:pointer-events-none disabled:opacity-60",
          className
        )}
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
        )}
        <span>{loading ? "جاري التحويل إلى Google..." : label}</span>
      </button>
    </div>
  );
}

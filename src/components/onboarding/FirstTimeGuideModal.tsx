"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/Button";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const ONBOARDING_STORAGE_KEY = "madrasaty-onboarding-v1";
export const OPEN_GUIDE_EVENT = "madrasaty:open-guide";

type GuideRole = "student" | "teacher" | "parent";

interface GuideSlide {
  readonly title: string;
  readonly summary: string;
}

const ROLE_SLIDES: Readonly<
  Record<
    GuideRole,
    {
      readonly label: string;
      readonly ctaHref: string;
      readonly ctaLabel: string;
      readonly slides: readonly GuideSlide[];
    }
  >
> = {
  student: {
    label: "أنا طالب",
    ctaHref: "/register",
    ctaLabel: "ابدأ تسجيلك الآن",
    slides: [
      {
        title: "١. أنشئ حسابك واختر صفك",
        summary: "سجّل بالبريد أو بضغطة واحدة بحساب Google واختر مرحلتك الدراسية.",
      },
      {
        title: "٢. اختر معلمك ومذكراتك",
        summary: "تصفح المعلمين والمحاضرات المسجلة ومذكرات PDF لموادك بسهولة.",
      },
      {
        title: "٣. احجز حصتك واختبر نفسك",
        summary: "احجز مقعدك في قاعة المدرسة أو حل الامتحانات الإلكترونية بنتيجة فورية.",
      },
    ],
  },
  teacher: {
    label: "أنا معلم",
    ctaHref: "/teacher/register",
    ctaLabel: "إنشاء صفحة معلم مجاناً",
    slides: [
      {
        title: "١. سجّل وحدد موادك وصفوفك",
        summary: "اختر المواد التي تدرسها والصفوف لتحصل على صفحتك العامة فوراً.",
      },
      {
        title: "٢. ارفع المذكرات وأنشئ امتحانات",
        summary: "أضف روابط مذكراتك واختبارات تصحح تلقائياً وتابع درجات طلابك.",
      },
      {
        title: "٣. انضم للمدارس واحجز القاعات",
        summary: "قدّم طلب انضمام لمدرستك، حجز القاعات، وأدر تحضير الطلاب بالاسم.",
      },
    ],
  },
  parent: {
    label: "ولي أمر",
    ctaHref: "/guide",
    ctaLabel: "عرض الدليل السريع",
    slides: [
      {
        title: "١. تابع مناهج ٢٠٢٦ / ٢٠٢٧",
        summary: "اطلع على خريطة التعليم العام العربي كاملة من أولى ابتدائي للثانوية.",
      },
      {
        title: "٢. اختر المعلم والمدرسة الأنسب",
        summary: "تصفح دليل المعلمين والمدارس الرسمية وشاهد المحاضرات والمذكرات.",
      },
      {
        title: "٣. راجع الحضور والدرجات",
        summary: "اطمئن على حجز حصص ابنك في المدرسة ونتائجه في الامتحانات التفاعلية.",
      },
    ],
  },
};

export function triggerOnboardingGuide() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_GUIDE_EVENT));
  }
}

/**
 * Unobtrusive First-Time Interactive Tutorial Modal:
 * opens once automatically on `/` for brand-new visitors (zero wall-of-text),
 * and stays re-openable anytime from the `?` icon in the top bar or `/guide`.
 */
export function FirstTimeGuideModal() {
  const [open, setOpen] = React.useState(false);
  const [role, setRole] = React.useState<GuideRole | null>(null);
  const [stepIdx, setStepIdx] = React.useState(0);

  React.useEffect(() => {
    const handleManualOpen = () => {
      setRole(null);
      setStepIdx(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_GUIDE_EVENT, handleManualOpen);

    let timerId: number | undefined;
    try {
      const path = window.location.pathname;
      const seen = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (path === "/" && seen !== "done") {
        timerId = window.setTimeout(() => {
          setOpen(true);
        }, 650);
      }
    } catch {
      // Ignore storage restrictions
    }

    return () => {
      window.removeEventListener(OPEN_GUIDE_EVENT, handleManualOpen);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  const dismiss = React.useCallback(() => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "done");
    } catch {
      // Ignore storage write errors
    }
    setOpen(false);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismiss]);

  if (!open) return null;

  const activeConfig = role ? ROLE_SLIDES[role] : null;
  const activeSlide = activeConfig ? activeConfig.slides[stepIdx] : null;
  const isLastStep = activeConfig
    ? stepIdx === activeConfig.slides.length - 1
    : false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="دليل البداية السريعة في منصة مدرستي"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#010B27]/65 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#C98718]/35 bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F1FD] px-3 py-1 text-xs font-extrabold text-[#011738] dark:bg-[#081E42] dark:text-[#F8C647]">
            <Sparkles className="h-3.5 w-3.5 text-[#C98718]" />
            <span>جولة سريعة (٣ خطوات)</span>
          </span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="إغلاق الدليل"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-sunken)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!activeConfig || !activeSlide ? (
          <div className="mt-4">
            <h2 className="text-xl font-extrabold text-[#011738] dark:text-white">
              أهلاً بك في منصة مدرستي
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
              اختر صفتك لنشرح لك المنصة في ثوانٍ:
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setRole("student");
                  setStepIdx(0);
                }}
                className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 text-center transition hover:border-[#012B65] hover:bg-[#E9F1FD] dark:hover:bg-[#081E42]"
              >
                <GraduationCap className="h-6 w-6 text-[#012B65] dark:text-[#F8C647]" />
                <span className="text-sm font-extrabold">أنا طالب</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole("teacher");
                  setStepIdx(0);
                }}
                className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 text-center transition hover:border-[#C98718] hover:bg-amber-50/70 dark:hover:bg-[#081E42]"
              >
                <UserCheck className="h-6 w-6 text-[#C98718] dark:text-[#F8C647]" />
                <span className="text-sm font-extrabold">أنا معلم</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole("parent");
                  setStepIdx(0);
                }}
                className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 text-center transition hover:border-emerald-600 hover:bg-emerald-50/70 dark:hover:bg-[#081E42]"
              >
                <HeartHandshake className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                <span className="text-sm font-extrabold">ولي أمر</span>
              </button>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={dismiss}
                className="min-h-[40px] cursor-pointer px-3 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                تخطي الآن
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#011738] text-[#F8C647]">
                {stepIdx === 0 ? (
                  <BookOpen className="h-6 w-6" />
                ) : stepIdx === 1 ? (
                  <ClipboardCheck className="h-6 w-6" />
                ) : (
                  <CalendarCheck className="h-6 w-6" />
                )}
              </div>
              <p className="mt-3 text-base font-extrabold text-[var(--text-primary)]">
                {activeSlide.title}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeSlide.summary}
              </p>
            </div>

            {/* Step Dots */}
            <div className="mt-4 flex items-center justify-center gap-1.5">
              {activeConfig.slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`الخطوة ${formatArabicNumber(idx + 1)}`}
                  onClick={() => setStepIdx(idx)}
                  className={cn(
                    "h-2 cursor-pointer rounded-full transition-all",
                    idx === stepIdx
                      ? "w-6 bg-[#012B65] dark:bg-[#F8C647]"
                      : "w-2 bg-[var(--border-strong)]"
                  )}
                />
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (stepIdx > 0) setStepIdx(stepIdx - 1);
                  else setRole(null);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-sunken)]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>السابق</span>
              </button>

              {isLastStep ? (
                <Link
                  href={activeConfig.ctaHref}
                  onClick={dismiss}
                  className={buttonVariants({ variant: "gold", size: "md" })}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{activeConfig.ctaLabel}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => i + 1)}
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  <span>التالي</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

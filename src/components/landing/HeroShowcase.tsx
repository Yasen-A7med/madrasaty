import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, GraduationCap, HelpCircle, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/Button";

export interface HeroShowcaseProps {
  readonly primaryHref: string;
  readonly primaryLabel: string;
}

/**
 * Simplified Mobile-First Madrasaty Hero prioritizing above-the-fold CTAs,
 * minimal concise Arabic copy, and Navy + Gold visual hierarchy.
 */
export function HeroShowcase({
  primaryHref,
  primaryLabel,
}: HeroShowcaseProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-12">
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
        {/* Hero Copy */}
        <div className="flex flex-col items-start lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C98718]/40 bg-[var(--bg-surface)]/95 px-3.5 py-1 text-xs font-bold text-[#011738] shadow-xs sm:text-sm dark:border-[#E6A82A]/45 dark:bg-[#081E42] dark:text-[#F8C647]">
            <GraduationCap className="h-4 w-4 shrink-0 text-[#C98718] dark:text-[#F8C647]" />
            <span>التعليم العام العربي · من الابتدائي للثانوي</span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold leading-[1.24] text-[#011738] dark:text-[var(--text-primary)] sm:text-4xl lg:text-[2.7rem]">
            منصة مدرستي —{" "}
            <span className="bg-gradient-to-l from-[#011738] via-[#012B65] to-[#C98718] bg-clip-text text-transparent dark:from-[#E9F1FD] dark:via-[#F8C647] dark:to-[#E6A82A]">
              تعلم .. تطور .. تحقق مستقبلك
            </span>
          </h1>

          <p className="mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            حصص المدرسة، المحاضرات، المذكرات، والامتحانات التفاعلية في مكان واحد وبسيط.
          </p>

          <div className="mt-5 grid w-full grid-cols-1 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Link
              href={primaryHref}
              prefetch={true}
              className={buttonVariants({
                variant: "gold",
                size: "lg",
                className: "w-full sm:w-auto shadow-md shadow-[#C98718]/20",
              })}
            >
              <span>{primaryLabel}</span>
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <Link
              href="/teachers"
              prefetch={true}
              className={buttonVariants({
                variant: "primary",
                size: "lg",
                className: "w-full sm:w-auto shadow-md shadow-[#011738]/20",
              })}
            >
              <Users className="h-5 w-5" />
              <span>تصفح المعلمين</span>
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-bold">
            <Link
              href="/teacher/register"
              className="text-[#012B65] hover:underline dark:text-[#F8C647]"
            >
              هل أنت معلم؟ أنشئ صفحتك مجاناً &larr;
            </Link>
            <Link
              href="/guide"
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#C98718]" />
              <span>كيف تستخدم المنصة؟</span>
            </Link>
          </div>

          <div className="mt-4 hidden flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--text-secondary)] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              ١٥ صفاً معتمداً ٢٠٢٦/٢٠٢٧
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#012B65] dark:text-[#4B8DF8]" />
              مذكرات واختبارات بتصحيح فوري
            </span>
          </div>
        </div>

        {/* Official Madrasaty Brand Emblem Pedestal (Compact on Mobile) */}
        <div className="relative lg:col-span-5">
          <div className="art-pedestal relative mx-auto max-w-[230px] overflow-hidden rounded-3xl p-3 sm:max-w-[350px] sm:p-5">
            <div className="relative mx-auto flex flex-col items-center justify-center rounded-2xl bg-[#011738] p-4 text-center shadow-inner sm:p-5">
              <Image
                src="/images/madrasaty-logo.webp"
                alt="الشعار الرسمي لمنصة مدرستي — تعلم .. تطور .. تحقق مستقبلك"
                width={240}
                height={240}
                priority
                fetchPriority="high"
                sizes="(max-width: 640px) 160px, 240px"
                className="h-auto w-[140px] object-contain drop-shadow-[0_10px_28px_rgba(230,168,42,0.28)] sm:w-[230px]"
              />
              <p className="mt-2.5 text-[11px] font-bold text-[#F8C647] sm:text-xs">
                منصة التعليم العام العربي في مصر
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

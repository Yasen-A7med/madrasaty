import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2, GraduationCap, PlayCircle, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/Button";

export interface HeroShowcaseProps {
  readonly primaryHref: string;
  readonly primaryLabel: string;
}

/**
 * Pure Server-Rendered Madrasaty Hero prioritizing LCP, Arabic RTL clarity,
 * and Royal Navy + Metallic Gold visual hierarchy across all Egyptian K-12 stages.
 */
export function HeroShowcase({
  primaryHref,
  primaryLabel,
}: HeroShowcaseProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Hero Copy (immediate first-paint visibility) */}
        <div className="flex flex-col items-start lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C98718]/40 bg-[var(--bg-surface)]/95 px-4 py-1.5 text-sm font-bold text-[#011738] shadow-xs dark:border-[#E6A82A]/45 dark:bg-[#081E42] dark:text-[#F8C647]">
            <GraduationCap className="h-4 w-4 shrink-0 text-[#C98718] dark:text-[#F8C647]" />
            <span>التعليم العام العربي · ابتدائي وإعدادي وثانوي (عام وبكالوريا)</span>
          </div>

          <h1 className="mt-5 text-3xl font-bold leading-[1.24] text-[#011738] dark:text-[var(--text-primary)] sm:text-4xl lg:text-[2.75rem]">
            منصة مدرستي —{" "}
            <span className="bg-gradient-to-l from-[#011738] via-[#012B65] to-[#C98718] bg-clip-text text-transparent dark:from-[#E9F1FD] dark:via-[#F8C647] dark:to-[#E6A82A]">
              تعلم .. تطور .. تحقق مستقبلك
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            حجز حصص القاعات المدرسية والمحاضرات المسجلة لجميع صفوف التعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧، بنظامي الثانوية العامة والبكالوريا المصرية.
          </p>

          <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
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
              href="/lectures"
              prefetch={true}
              className={buttonVariants({
                variant: "primary",
                size: "lg",
                className: "w-full sm:w-auto shadow-md shadow-[#011738]/20",
              })}
            >
              <PlayCircle className="h-5 w-5" />
              <span>مكتبة المحاضرات</span>
            </Link>

            <Link
              href="/curriculum"
              prefetch={true}
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "w-full sm:w-auto bg-[var(--bg-surface)]/95",
              })}
            >
              <BookOpen className="h-5 w-5 text-[#012B65] dark:text-[#F8C647]" />
              <span>دليل المناهج ٢٠٢٦/٢٠٢٧</span>
            </Link>

            <Link
              href="/teacher/login"
              prefetch={false}
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "w-full sm:w-auto bg-[var(--bg-surface)]/95",
              })}
            >
              <Users className="h-5 w-5 text-[#012B65] dark:text-[#F8C647]" />
              <span>بوابة المعلم</span>
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-emerald-400" />
              تغطية كاملة من أولى ابتدائي لثالثة ثانوي
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#012B65] dark:text-[#4B8DF8]" />
              حجز مقاعد القاعات بالاسم
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#8F5B04] dark:text-[#F8C647]" />
              فصل دقيق بين العام والبكالوريا
            </span>
          </div>
        </div>

        {/* Official Madrasaty Brand Emblem Pedestal (High Priority LCP) */}
        <div className="relative lg:col-span-5">
          <div className="art-pedestal relative mx-auto max-w-[340px] overflow-hidden rounded-3xl p-4 sm:max-w-[390px] sm:p-5">
            <div className="relative mx-auto flex flex-col items-center justify-center rounded-2xl bg-[#011738] p-5 text-center shadow-inner">
              <Image
                src="/images/madrasaty-logo.webp"
                alt="الشعار الرسمي لمنصة مدرستي — تعلم .. تطور .. تحقق مستقبلك"
                width={260}
                height={260}
                priority
                fetchPriority="high"
                sizes="(max-width: 640px) 240px, 260px"
                className="h-auto w-[220px] sm:w-[260px] object-contain drop-shadow-[0_10px_28px_rgba(230,168,42,0.28)] transition-transform duration-500 ease-out hover:scale-[1.03]"
              />
              <p className="mt-3 text-xs font-bold text-[#F8C647]">
                المنصة الرسمية لمدارس التعليم العام العربي
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                ابتدائي · إعدادي · ثانوية عامة · البكالوريا المصرية
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

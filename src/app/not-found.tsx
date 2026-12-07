import Link from "next/link";
import { BookOpen, Home } from "lucide-react";
import { MadrasatyLogo } from "@/components/brand/MadrasatyLogo";
import { buttonVariants } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-hero)] px-4 py-12 text-center">
      <Link href="/" className="mb-8 inline-flex">
        <MadrasatyLogo size="lg" showWordmark showSubtitle />
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 hairline-lift">
        <p className="text-4xl font-bold text-[#012B65] dark:text-[#F8C647] tabular-nums">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
          الصفحة غير موجودة
        </h1>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className={buttonVariants({ variant: "emerald", size: "lg" })}
          >
            <Home className="h-5 w-5" />
            <span>الرئيسية</span>
          </Link>
          <Link
            href="/curriculum"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <BookOpen className="h-5 w-5" />
            <span>خريطة المناهج</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

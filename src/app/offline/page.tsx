"use client";

import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/Button";

export default function OfflinePage() {
  return (
    <div className="ambient-mesh flex min-h-dvh items-center justify-center px-4 py-10 text-center">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 shadow-lg">
        <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E9F1FD] text-[#011738] dark:bg-[#E6A82A]/15 dark:text-[#F8C647]">
          <WifiOff className="h-8 w-8" />
        </span>

        <h1 className="mt-5 text-2xl font-extrabold text-[var(--text-primary)]">
          لا يوجد اتصال بالإنترنت
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          تحقق من اتصالك بالشبكة ثم أعد المحاولة للوصول إلى حصصك ومحاضراتك في منصة مدرستي.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => window.location.reload()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            إعادة المحاولة
          </Button>
          <Link
            href="/"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            الرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

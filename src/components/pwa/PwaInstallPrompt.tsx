"use client";

import * as React from "react";
import Image from "next/image";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

const DISMISS_STORAGE_KEY = "madrasaty-pwa-dismissed-until";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isMobileUa = /Android|iPhone|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isSmallViewport = window.matchMedia("(max-width: 767px)").matches;
  return isMobileUa || isSmallViewport;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaStandalone || iosStandalone;
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isWebKit = /WebKit/i.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isWebKit && !isOtherIosBrowser;
}

/**
 * Smart Mobile-Only PWA Installer & Service Worker Registrar:
 * - Registers `/sw.js` safely across all environments.
 * - Shows a sleek floating RTL install card strictly on mobile phones when NOT installed.
 * - Supports native Chromium `beforeinstallprompt` AND concise 1-line iOS Safari guidance.
 */
export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [visibleMode, setVisibleMode] = React.useState<"chromium" | "ios" | null>(
    null
  );
  const [installing, setInstalling] = React.useState(false);

  React.useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => undefined);
    }
  }, []);

  React.useEffect(() => {
    if (isStandaloneMode() || !isMobileBrowser()) {
      return;
    }

    try {
      const suppressedUntil = Number(
        window.localStorage.getItem(DISMISS_STORAGE_KEY) || "0"
      );
      if (Number.isFinite(suppressedUntil) && suppressedUntil > Date.now()) {
        return;
      }
    } catch {
      // Ignore storage access restriction
    }

    if (isIosSafariBrowser()) {
      const timer = window.setTimeout(() => {
        setVisibleMode("ios");
      }, 1200);
      return () => window.clearTimeout(timer);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisibleMode("chromium");
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setVisibleMode(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(
        DISMISS_STORAGE_KEY,
        String(Date.now() + COOLDOWN_MS)
      );
    } catch {
      // Ignore storage write errors
    }
    setVisibleMode(null);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisibleMode(null);
      } else {
        handleDismiss();
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  };

  if (!visibleMode) {
    return null;
  }

  return (
    <aside
      dir="rtl"
      aria-label="تثبيت تطبيق منصة مدرستي"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md md:hidden"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-[#C98718]/35 bg-[var(--bg-surface)]/95 p-3 shadow-[0_18px_40px_-14px_rgba(1,23,56,0.35)] backdrop-blur-xl dark:border-[#E6A82A]/35 dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.7)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#C98718]/40 bg-[#011738] p-0.5">
          <Image
            src="/icons/icon-192x192.png"
            alt="شعار منصة مدرستي"
            width={40}
            height={40}
            className="h-full w-full rounded-full object-contain"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            تثبيت تطبيق منصة مدرستي
          </p>
          {visibleMode === "ios" ? (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
              <Share className="h-3.5 w-3.5 shrink-0 text-[#012B65] dark:text-[#F8C647]" />
              <span>اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية»</span>
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              تعلم .. تطور .. تحقق مستقبلك · وصول سريع لحصصك ومحاضراتك
            </p>
          )}
        </div>

        {visibleMode === "chromium" && (
          <button
            type="button"
            disabled={installing}
            onClick={handleInstallClick}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#011738] px-3.5 py-2 text-xs font-extrabold text-[#F8C647] transition hover:bg-[#012B65] disabled:opacity-60 dark:bg-[#E6A82A] dark:text-[#011738] dark:hover:bg-[#F8C647]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{installing ? "جاري..." : "تثبيت"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="إغلاق إشعار التثبيت"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--bg-sunken)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}

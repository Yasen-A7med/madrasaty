"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, Home, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const HIDDEN_PREFIXES = [
  "/login",
  "/register",
  "/teacher/login",
  "/teacher/register",
  "/super-admin",
];

/**
 * Mobile-only bottom app bar (`md:hidden`) giving instant thumb-reach navigation
 * across Home, Teachers, Interactive Quizzes, and the user's own Portal/Account.
 */
export function MobileBottomNav() {
  const pathname = usePathname() || "/";
  const [accountHref, setAccountHref] = React.useState("/login");

  React.useEffect(() => {
    let active = true;
    if (typeof document === "undefined" || !document.cookie.includes("sb-")) {
      queueMicrotask(() => {
        if (active) setAccountHref("/login");
      });
      return () => {
        active = false;
      };
    }
    fetch(`/api/auth/nav?path=${encodeURIComponent(pathname)}`, {
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { portalHref?: string } | null) => {
        if (active && data?.portalHref) {
          setAccountHref(data.portalHref);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pathname]);

  const hiddenOnRoute =
    HIDDEN_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    ) || /^\/s\/[^/]+\/admin/.test(pathname);

  if (hiddenOnRoute) return null;

  const isAccountActive =
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/settings") ||
    pathname.includes("/student");

  const items = [
    {
      href: "/",
      label: "الرئيسية",
      active: pathname === "/",
      icon: Home,
    },
    {
      href: "/teachers",
      label: "المعلمون",
      active: pathname === "/teachers" || pathname.startsWith("/teachers/"),
      icon: Users,
    },
    {
      href: "/quizzes",
      label: "الامتحانات",
      active: pathname === "/quizzes" || pathname.startsWith("/quizzes/"),
      icon: ClipboardCheck,
    },
    {
      href: accountHref,
      label: accountHref === "/login" ? "دخول" : "حسابي",
      active: isAccountActive,
      icon: User,
    },
  ] as const;

  return (
    <nav
      aria-label="التنقل السفلي للجوال"
      dir="rtl"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden print:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition-colors",
                item.active
                  ? "bg-[#011738] text-[#F8C647] dark:bg-[#023577]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-sunken)] hover:text-[var(--text-primary)]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

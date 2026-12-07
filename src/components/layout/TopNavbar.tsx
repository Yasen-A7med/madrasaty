"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HelpCircle, LogOut, Menu, Settings, User, X } from "lucide-react";
import { signOutAction } from "@/application/auth/actions";
import { MadrasatyLogo } from "@/components/brand/MadrasatyLogo";
import { triggerOnboardingGuide } from "@/components/onboarding/FirstTimeGuideModal";
import { Button, buttonVariants } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { UserRole } from "@/infrastructure/supabase/database.types";
import { cn } from "@/lib/utils";

export interface TopNavbarLink {
  readonly href: string;
  readonly label: string;
  readonly active?: boolean;
}

export interface TopNavbarUser {
  readonly role: UserRole;
  readonly roleLabelAr: string;
  readonly codeLabel?: string | null;
}

export interface TopNavbarProps {
  readonly brandHref?: string;
  readonly school?: {
    readonly slug: string;
    readonly nameAr: string;
    readonly logoUrl?: string | null;
  } | null;
  readonly links?: readonly TopNavbarLink[];
  readonly user?: TopNavbarUser | null;
  readonly ctaHref?: string;
  readonly ctaLabel?: string;
  readonly onSignOut?: () => void | Promise<void>;
  readonly className?: string;
}

/**
 * Redesigned floating frosted-glass navbar:
 * clean 3-zone layout with segmented pill links locked per account role,
 * zero duplicate buttons or broken school-picker links, and >= 44px touch targets.
 */
export function TopNavbar({
  brandHref = "/",
  school,
  links = [],
  user,
  ctaHref = "/register",
  ctaLabel = "حساب جديد",
  onSignOut,
  className,
}: TopNavbarProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [syncedNav, setSyncedNav] = React.useState<{
    readonly user: TopNavbarUser | null;
    readonly links: readonly TopNavbarLink[] | null;
  } | null>(null);

  // For statically cached public SEO pages (`user === undefined`), sync navbar auth state ONLY when an auth cookie exists.
  React.useEffect(() => {
    if (user !== undefined) return;
    if (typeof document === "undefined" || !document.cookie.includes("sb-")) return;
    let active = true;
    const path = typeof window !== "undefined" ? window.location.pathname : "/";
    fetch(`/api/auth/nav?path=${encodeURIComponent(path)}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: TopNavbarUser | null; links?: readonly TopNavbarLink[] | null } | null) => {
        if (!active || !data) return;
        setSyncedNav({
          user: data.user ?? null,
          links: Array.isArray(data.links) ? data.links : null,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  const activeUser = user !== undefined ? user : (syncedNav?.user ?? null);
  const activeLinks =
    user === undefined && syncedNav?.links ? syncedNav.links : links;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      if (onSignOut) {
        await onSignOut();
      } else {
        await signOutAction();
      }
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
      setMobileOpen(false);
    }
  };

  return (
    <header className={cn("sticky top-0 z-40 px-3 pt-3 sm:px-6", className)}>
      <div className="mx-auto max-w-6xl glass-bar rounded-2xl px-3.5 sm:px-5">
        <div className="flex h-16 items-center justify-between gap-3">
          {/* Start: Brand + Optional Active School Pill */}
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href={brandHref}
              className="group inline-flex shrink-0 items-center rounded-xl transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98718]/45"
            >
              <MadrasatyLogo size="sm" showWordmark />
            </Link>

            {school && (
              <>
                <span
                  className="hidden h-5 w-px bg-[var(--border-hairline)] lg:inline-block"
                  aria-hidden="true"
                />
                <span className="hidden min-w-0 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/85 px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] lg:inline-flex">
                  {school.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={school.logoUrl}
                      alt={school.nameAr}
                      className="h-5 w-5 shrink-0 rounded-md bg-white p-0.5 object-contain"
                    />
                  )}
                  <span className="max-w-[180px] truncate">{school.nameAr}</span>
                </span>
              </>
            )}
          </div>

          {/* Center: Clean Role-Aware Segmented Navigation */}
          {activeLinks.length > 0 && (
            <nav
              className="hidden items-center gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/65 p-1 md:flex"
              aria-label="التنقل الرئيسي"
            >
              {activeLinks.slice(0, 4).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  className={cn(
                    "relative inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-sm font-bold transition-colors whitespace-nowrap",
                    item.active
                      ? "text-[#012B65] dark:text-[#F8C647]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {item.active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[var(--bg-surface)] shadow-xs ring-1 ring-[var(--border-hairline)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              ))}
            </nav>
          )}

          {/* End: Guide + Theme Switcher + Role Account Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={triggerOnboardingGuide}
              aria-label="دليل الاستخدام"
              title="دليل الاستخدام"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[#012B65] transition-colors hover:border-[#C98718]/50 hover:bg-[var(--bg-sunken)] dark:text-[#F8C647]"
            >
              <HelpCircle className="h-4.5 w-4.5" />
            </button>
            <ThemeToggle />

            {activeUser ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/settings"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/85 px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[#C98718]/50 hover:bg-[#E9F1FD] dark:hover:bg-[#081E42]"
                  title="إعدادات الحساب"
                >
                  <User className="h-4 w-4 shrink-0 text-[#012B65] dark:text-[#F8C647]" />
                  <span className="max-w-[120px] truncate">
                    {activeUser.codeLabel || activeUser.roleLabelAr}
                  </span>
                  <span className="rounded-md bg-[#012B65]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#012B65] dark:bg-[#E6A82A]/18 dark:text-[#F8C647]">
                    {activeUser.roleLabelAr}
                  </span>
                  <Settings className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  loading={signingOut}
                  onClick={handleSignOut}
                  leftIcon={<LogOut className="h-4 w-4" />}
                >
                  خروج
                </Button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/login"
                  prefetch={false}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  دخول
                </Link>
                <Link
                  href={ctaHref}
                  prefetch={false}
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  {ctaLabel}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] md:hidden cursor-pointer"
              aria-label={mobileOpen ? "إغلاق القائمة" : "فتح القائمة"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Crisp Mobile Drawer */}
        {mobileOpen && (
          <div className="css-reveal overflow-hidden border-t border-[var(--border-hairline)] md:hidden">
              <div className="py-3">
                {school && (
                  <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]">
                    {school.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={school.logoUrl}
                        alt={school.nameAr}
                        className="h-6 w-6 shrink-0 rounded-md object-contain"
                      />
                    )}
                    <span className="truncate">{school.nameAr}</span>
                  </div>
                )}

                {activeLinks.length > 0 && (
                  <nav className="flex flex-col gap-1.5" aria-label="قائمة الجوال">
                    {activeLinks.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex min-h-[48px] items-center rounded-xl px-4 text-base font-semibold",
                          item.active
                            ? "bg-[#E9F1FD] text-[#012B65] dark:bg-[#E6A82A]/15 dark:text-[#F8C647]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-sunken)]"
                        )}
                      >
                        {item.label}
                      </Link>
                    ))}
                      <Link
                        href="/guide"
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-[48px] items-center gap-2 rounded-xl px-4 text-base font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-sunken)]"
                      >
                        <HelpCircle className="h-4 w-4 text-[#C98718]" />
                        <span>دليل الاستخدام</span>
                      </Link>
                  </nav>
                )}

                <div className="mt-3 flex flex-col gap-2.5 border-t border-[var(--border-hairline)] pt-3 sm:hidden">
                  {activeUser ? (
                    <>
                      <div className="flex items-center justify-between px-1 text-sm">
                        <span className="text-[var(--text-muted)]">الحساب الحالي</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {activeUser.codeLabel || activeUser.roleLabelAr} · {activeUser.roleLabelAr}
                        </span>
                      </div>
                      <Link
                        href="/settings"
                        onClick={() => setMobileOpen(false)}
                        className={buttonVariants({ variant: "outline", size: "md", fullWidth: true })}
                      >
                        <Settings className="h-4 w-4" />
                        <span>إعدادات الحساب</span>
                      </Link>
                      <Button
                        variant="outline"
                        size="lg"
                        fullWidth
                        loading={signingOut}
                        onClick={handleSignOut}
                        leftIcon={<LogOut className="h-5 w-5" />}
                      >
                        تسجيل الخروج
                      </Button>
                    </>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <Link
                        href="/login"
                        onClick={() => setMobileOpen(false)}
                        className={buttonVariants({ variant: "outline", size: "md", fullWidth: true })}
                      >
                        دخول
                      </Link>
                      <Link
                        href={ctaHref}
                        onClick={() => setMobileOpen(false)}
                        className={buttonVariants({ variant: "primary", size: "md", fullWidth: true })}
                      >
                        {ctaLabel}
                      </Link>
                    </div>
                  )}
                </div>
              </div>
          </div>
        )}
      </div>
    </header>
  );
}

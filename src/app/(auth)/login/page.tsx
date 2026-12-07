import type { Metadata } from "next";
import { LoginClient } from "@/components/auth/LoginClient";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getGoogleAuthStatus } from "@/lib/auth-providers";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export interface LoginPageProps {
  readonly searchParams?: Promise<{
    readonly error?: string;
    readonly next?: string;
    readonly email?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const googleAuth = await getGoogleAuthStatus();

  const rawNext = resolvedParams.next;
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : null;

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks(null, "/login")}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <LoginClient
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
          initialErrorCode={resolvedParams.error ?? null}
          initialEmail={resolvedParams.email ?? null}
          nextPath={safeNext}
        />
      </main>
      <SupportFooter />
    </div>
  );
}

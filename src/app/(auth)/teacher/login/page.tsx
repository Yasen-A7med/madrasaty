import type { Metadata } from "next";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherAuthClient } from "@/components/teacher/TeacherAuthClient";
import { getGoogleAuthStatus } from "@/lib/auth-providers";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "تسجيل دخول المعلم — منصة مدرستي",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export default async function TeacherLoginPage() {
  const googleAuth = await getGoogleAuthStatus();

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks(null, "/teacher/login")}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <TeacherAuthClient
          mode="login"
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
        />
      </main>
      <SupportFooter />
    </div>
  );
}

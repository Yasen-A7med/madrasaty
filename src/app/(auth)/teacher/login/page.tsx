import type { Metadata } from "next";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherAuthClient } from "@/components/teacher/TeacherAuthClient";
import { getGoogleAuthStatus } from "@/lib/auth-providers";

export const metadata: Metadata = {
  title: "تسجيل دخول المعلم — مُدَرَّج",
};

export const dynamic = "force-dynamic";

export default async function TeacherLoginPage() {
  const googleAuth = await getGoogleAuthStatus();

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={[
          { href: "/", label: "الرئيسية" },
          { href: "/teacher/register", label: "حساب معلم جديد" },
          { href: "/login", label: "دخول الطالب" },
        ]}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <TeacherAuthClient
          mode="login"
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
        />
      </main>
    </div>
  );
}

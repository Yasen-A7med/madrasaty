import type { Metadata } from "next";
import { listK12RegistrationCatalog } from "@/application/account/k12-catalog";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherAuthClient } from "@/components/teacher/TeacherAuthClient";
import { getGoogleAuthStatus } from "@/lib/auth-providers";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "إنشاء حساب معلم جديد — منصة مدرستي",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export default async function TeacherRegisterPage() {
  const [schoolsCatalog, googleAuth] = await Promise.all([
    listK12RegistrationCatalog(),
    getGoogleAuthStatus(),
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks(null, "/teacher/login")}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <TeacherAuthClient
          mode="register"
          schoolsCatalog={schoolsCatalog}
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
        />
      </main>
      <SupportFooter />
    </div>
  );
}

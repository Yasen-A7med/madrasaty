import type { Metadata } from "next";
import { listBaccalaureateRegistrationCatalog } from "@/application/account/actions";
import { RegisterClient } from "@/components/auth/RegisterClient";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getGoogleAuthStatus } from "@/lib/auth-providers";

export const metadata: Metadata = {
  title: "إنشاء حساب طالب جديد — تانية ثانوي بكالوريا",
};

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const [googleAuth, schoolsCatalog] = await Promise.all([
    getGoogleAuthStatus(),
    listBaccalaureateRegistrationCatalog(),
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={[
          { href: "/", label: "الرئيسية" },
          { href: "/login", label: "تسجيل الدخول" },
          { href: "/teacher/register", label: "حساب معلم جديد" },
        ]}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <RegisterClient
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
          schoolsCatalog={schoolsCatalog}
        />
      </main>
    </div>
  );
}

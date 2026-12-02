import type { Metadata } from "next";
import { listBaccalaureateRegistrationCatalog } from "@/application/account/actions";
import { RegisterClient } from "@/components/auth/RegisterClient";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { getGoogleAuthStatus } from "@/lib/auth-providers";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "إنشاء حساب طالب جديد — تانية ثانوي بكالوريا",
  robots: { index: false, follow: true },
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
        links={buildTopNavbarLinks(null, "/register")}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <RegisterClient
          initialGoogleEnabled={googleAuth.enabled}
          googleClientId={googleAuth.clientId}
          directRedirectReady={googleAuth.directRedirectReady}
          schoolsCatalog={schoolsCatalog}
        />
      </main>
      <SupportFooter />
    </div>
  );
}
